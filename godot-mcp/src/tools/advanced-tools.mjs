import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  assertGodotProject,
  resolveResPath,
  toResPath,
  writeFileAtomic,
} from '../utils/paths.mjs';
import { parseGodotDiagnostics, runGodotCli } from '../utils/godot-cli.mjs';
import { callEditorBridge } from '../utils/bridge-client.mjs';

const IGNORE_DIRS = new Set(['.godot', '.git', 'node_modules', '.import']);
const REF_EXTENSIONS = new Set(['.tscn', '.tres', '.gd', '.gdshader', '.godot', '.cfg']);

function walkProjectFiles(root, filterExtSet) {
  const out = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (IGNORE_DIRS.has(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (!filterExtSet || filterExtSet.has(path.extname(entry.name).toLowerCase())) {
        out.push(full);
      }
    }
  }
  walk(root);
  return out;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Minimal TCP LSP client (Content-Length framed JSON-RPC) for Godot's built-in GDScript LSP.
 */
function callGodotLsp({ host = '127.0.0.1', port = 6005, requests = [], timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let rawBuf = Buffer.alloc(0);
    const responses = new Map();
    const pendingIds = new Set();
    let settled = false;

    const finish = (err, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(val);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Godot LSP timeout at ${host}:${port}. Is the Godot editor open with GDScript Language Server enabled?`));
    }, timeoutMs);

    const sendFrame = (obj) => {
      const body = Buffer.from(JSON.stringify(obj), 'utf8');
      const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii');
      socket.write(Buffer.concat([header, body]));
    };

    socket.on('connect', () => {
      for (const req of requests) {
        if (req.id !== undefined) pendingIds.add(req.id);
        sendFrame(req);
      }
    });

    socket.on('data', (chunk) => {
      rawBuf = Buffer.concat([rawBuf, chunk]);
      while (true) {
        const sepIdx = rawBuf.indexOf('\r\n\r\n');
        if (sepIdx === -1) break;
        const headerStr = rawBuf.slice(0, sepIdx).toString('ascii');
        const lenMatch = headerStr.match(/Content-Length:\s*(\d+)/i);
        if (!lenMatch) break;
        const contentLen = Number.parseInt(lenMatch[1], 10);
        const msgEnd = sepIdx + 4 + contentLen;
        if (rawBuf.length < msgEnd) break;
        const bodyStr = rawBuf.slice(sepIdx + 4, msgEnd).toString('utf8');
        rawBuf = rawBuf.slice(msgEnd);
        try {
          const msg = JSON.parse(bodyStr);
          if (msg.id !== undefined && pendingIds.has(msg.id)) {
            responses.set(msg.id, msg);
            if (responses.size === pendingIds.size) {
              finish(null, responses);
              return;
            }
          }
        } catch {
          // Skip malformed frame
        }
      }
    });

    socket.on('error', (err) => {
      finish(new Error(`Cannot connect to Godot GDScript LSP at ${host}:${port} (${err.code || err.message}).`));
    });
  });
}

export const advancedTools = [
  {
    name: 'project_rename_file',
    domain: 'project',
    description: 'Safely rename or move a project file along with its Godot 4.4+ .uid sidecar, updating res:// references in .tscn, .tres, .gd, and project.godot. Defaults to preview=true.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'oldPath', 'newPath'],
      properties: {
        projectPath: { type: 'string' },
        oldPath: { type: 'string', description: 'e.g. res://scripts/old.gd' },
        newPath: { type: 'string', description: 'e.g. res://scripts/new.gd' },
        preview: { type: 'boolean', default: true, description: 'If true, report planned changes without modifying disk.' },
      },
    },
    async handler({ projectPath, oldPath, newPath, preview = true }) {
      const { root } = assertGodotProject(projectPath);
      const absOld = resolveResPath(root, oldPath);
      const absNew = resolveResPath(root, newPath);
      const resOld = toResPath(root, absOld);
      const resNew = toResPath(root, absNew);

      if (!fs.existsSync(absOld)) {
        throw new Error(`Source file does not exist: ${resOld}`);
      }
      if (fs.existsSync(absNew)) {
        throw new Error(`Destination file already exists: ${resNew}`);
      }

      const oldUid = `${absOld}.uid`;
      const newUid = `${absNew}.uid`;
      const hasUid = fs.existsSync(oldUid);

      const files = walkProjectFiles(root, REF_EXTENSIONS);
      const updatedFiles = [];

      for (const file of files) {
        const raw = fs.readFileSync(file, 'utf8');
        if (!raw.includes(resOld)) continue;
        const occurrences = raw.split(resOld).length - 1;
        updatedFiles.push({ file: toResPath(root, file), occurrences });
        if (!preview) {
          const next = raw.split(resOld).join(resNew);
          writeFileAtomic(file, next);
        }
      }

      if (!preview) {
        fs.mkdirSync(path.dirname(absNew), { recursive: true });
        fs.renameSync(absOld, absNew);
        if (hasUid) {
          fs.renameSync(oldUid, newUid);
        }
      }

      return {
        preview,
        renamed: !preview,
        from: resOld,
        to: resNew,
        uidSidecarMoved: hasUid,
        affectedReferences: updatedFiles,
      };
    },
  },
  {
    name: 'gdscript_rename_symbol',
    domain: 'script',
    description: 'Project-wide word-boundary symbol rename across .gd files. Defaults to preview=true for safe review before applying.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'oldName', 'newName'],
      properties: {
        projectPath: { type: 'string' },
        oldName: { type: 'string' },
        newName: { type: 'string' },
        preview: { type: 'boolean', default: true },
      },
    },
    async handler({ projectPath, oldName, newName, preview = true }) {
      const { root } = assertGodotProject(projectPath);
      if (!/^[A-Za-z_]\w*$/.test(oldName) || !/^[A-Za-z_]\w*$/.test(newName)) {
        throw new Error('oldName and newName must be valid GDScript identifiers.');
      }

      const pattern = new RegExp(`\\b${escapeRegExp(oldName)}\\b`, 'g');
      const gdFiles = walkProjectFiles(root, new Set(['.gd']));
      const changes = [];
      let totalReplacements = 0;

      for (const file of gdFiles) {
        const raw = fs.readFileSync(file, 'utf8');
        const matches = raw.match(pattern);
        if (!matches || matches.length === 0) continue;
        totalReplacements += matches.length;
        changes.push({ file: toResPath(root, file), replacements: matches.length });
        if (!preview) {
          writeFileAtomic(file, raw.replace(pattern, newName));
        }
      }

      return { preview, applied: !preview, oldName, newName, totalReplacements, changes };
    },
  },
  {
    name: 'gdscript_lsp',
    domain: 'script',
    description: 'Query Godot 4.x built-in GDScript Language Server (default 127.0.0.1:6005) for hover docs, definition, references, or document symbols.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scriptPath', 'action'],
      properties: {
        projectPath: { type: 'string' },
        scriptPath: { type: 'string' },
        action: { type: 'string', enum: ['hover', 'definition', 'references', 'document_symbols'] },
        line: { type: 'integer', default: 1, description: '1-based line number (for hover/definition/references).' },
        character: { type: 'integer', default: 1, description: '1-based column number (for hover/definition/references).' },
        port: { type: 'integer', default: 6005 },
      },
    },
    async handler({ projectPath, scriptPath, action, line = 1, character = 1, port = undefined }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scriptPath);
      const lspPort = port ?? (Number.parseInt(process.env.GODOT_LSP_PORT || '', 10) || 6005);
      const fileUri = pathToFileURL(abs).href;
      const rootUri = pathToFileURL(root).href;
      const text = fs.readFileSync(abs, 'utf8');

      const actionMethodMap = {
        hover: 'textDocument/hover',
        definition: 'textDocument/definition',
        references: 'textDocument/references',
        document_symbols: 'textDocument/documentSymbol',
      };

      const actionParams = {
        textDocument: { uri: fileUri },
      };
      if (action !== 'document_symbols') {
        actionParams.position = { line: Math.max(0, line - 1), character: Math.max(0, character - 1) };
      }
      if (action === 'references') {
        actionParams.context = { includeDeclaration: true };
      }

      const responses = await callGodotLsp({
        port: lspPort,
        requests: [
          {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: { processId: process.pid, rootUri, capabilities: {} },
          },
          { jsonrpc: '2.0', method: 'initialized', params: {} },
          {
            jsonrpc: '2.0',
            method: 'textDocument/didOpen',
            params: {
              textDocument: { uri: fileUri, languageId: 'gdscript', version: 1, text },
            },
          },
          {
            jsonrpc: '2.0',
            id: 2,
            method: actionMethodMap[action],
            params: actionParams,
          },
        ],
      });

      const target = responses.get(2);
      if (target?.error) {
        throw new Error(`LSP error: ${target.error.message || JSON.stringify(target.error)}`);
      }
      return { action, script: toResPath(root, abs), result: target?.result ?? null };
    },
  },
  {
    name: 'lookup_godot_api',
    domain: 'diagnostics',
    description: 'Inspect a Godot 4.8 class API (parent class, properties, methods, signals) directly from ClassDB via the open editor bridge or headless Godot CLI fallback.',
    inputSchema: {
      type: 'object',
      required: ['className'],
      properties: {
        className: { type: 'string', description: 'e.g. CharacterBody2D, Trail3D, AudioStreamPlayer.' },
        projectPath: { type: 'string', description: 'Optional project path used for headless CLI fallback.' },
        includeInherited: { type: 'boolean', default: false },
      },
    },
    async handler({ className, projectPath = '', includeInherited = false }) {
      try {
        return await callEditorBridge('lookup_godot_api', { className, includeInherited }, 2500);
      } catch {
        // Fallback to headless GDScript via Godot CLI
      }

      const noInheritance = includeInherited ? 'false' : 'true';
      const gd = [
        'extends SceneTree',
        'func _init() -> void:',
        `\tvar cls: StringName = &"${className.replace(/[^A-Za-z0-9_]/g, '')}"`,
        '\tif not ClassDB.class_exists(cls):',
        '\t\tprint(JSON.stringify({"found": false, "className": String(cls)}))',
        '\t\tquit(1)',
        '\t\treturn',
        '\tvar methods: Array[String] = []',
        `\tfor m: Dictionary in ClassDB.class_get_method_list(cls, ${noInheritance}):`,
        '\t\tmethods.append(str(m.get("name", "")))',
        '\tvar props: Array[String] = []',
        `\tfor p: Dictionary in ClassDB.class_get_property_list(cls, ${noInheritance}):`,
        '\t\tprops.append(str(p.get("name", "")))',
        '\tvar sigs: Array[String] = []',
        `\tfor s: Dictionary in ClassDB.class_get_signal_list(cls, ${noInheritance}):`,
        '\t\tsigs.append(str(s.get("name", "")))',
        '\tprint("MCP_API_JSON:" + JSON.stringify({"found": true, "className": String(cls), "parent": String(ClassDB.get_parent_class(cls)), "methods": methods, "properties": props, "signals": sigs}))',
        '\tquit(0)',
        '',
      ].join('\n');

      const tmpDir = projectPath ? assertGodotProject(projectPath).root : fs.mkdtempSync(path.join(process.env.TEMP || '/tmp', 'godot-api-'));
      const tmpScript = path.join(tmpDir, `.mcp_api_lookup_${Date.now()}.gd`);
      fs.writeFileSync(tmpScript, gd, 'utf8');
      try {
        const res = await runGodotCli(['--headless', '--script', tmpScript], { timeoutMs: 20000 });
        const line = res.stdout.split(/\r?\n/).find((l) => l.startsWith('MCP_API_JSON:'));
        if (!line) {
          throw new Error(`Failed to query ClassDB for ${className}: ${res.stderr || res.stdout}`);
        }
        return JSON.parse(line.slice('MCP_API_JSON:'.length));
      } finally {
        if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
        if (!projectPath && fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
  },
  {
    name: 'capture_movie',
    domain: 'testing',
    description: 'Run Godot Movie Maker (--write-movie) at a fixed FPS for deterministic visual playtests (outputs PNG+WAV frames or MJPEG AVI).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'outputPath'],
      properties: {
        projectPath: { type: 'string' },
        outputPath: { type: 'string', description: 'e.g. builds/capture/frame.png or builds/capture/test.avi' },
        fps: { type: 'integer', default: 30 },
        frames: { type: 'integer', default: 60 },
        scenePath: { type: 'string', description: 'Optional specific res:// scene.' },
      },
    },
    async handler({ projectPath, outputPath, fps = 30, frames = 60, scenePath = '' }) {
      const { root } = assertGodotProject(projectPath);
      const resolvedOut = resolveResPath(root, outputPath);
      fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

      const args = [
        '--path', root,
        '--write-movie', resolvedOut,
        '--fixed-fps', String(Math.max(1, fps)),
        '--quit-after', String(Math.max(1, frames)),
      ];
      if (scenePath) {
        const absScene = resolveResPath(root, scenePath);
        if (!/\.(tscn|scn)$/i.test(absScene)) {
          throw new Error('scenePath must point to a .tscn or .scn file inside the project.');
        }
        args.push(toResPath(root, absScene));
      }

      const res = await runGodotCli(args, { cwd: root, timeoutMs: 120000 });
      return {
        ok: res.ok,
        outputPath: resolvedOut,
        fps,
        frames,
        durationMs: res.durationMs,
        diagnostics: parseGodotDiagnostics(`${res.stdout}\n${res.stderr}`),
      };
    },
  },
  {
    name: 'project_import_assets',
    domain: 'diagnostics',
    description: 'Run Godot headless --import to refresh .godot/imported assets and the global class_name cache (recommended on fresh checkouts).',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
      },
    },
    async handler({ projectPath }) {
      const { root } = assertGodotProject(projectPath);
      const res = await runGodotCli(['--headless', '--path', root, '--import', '--quit'], { cwd: root, timeoutMs: 120000 });
      return {
        ok: res.ok,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        diagnostics: parseGodotDiagnostics(`${res.stdout}\n${res.stderr}`),
      };
    },
  },
];
