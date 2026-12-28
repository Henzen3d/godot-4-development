import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { getConfig } from '../config.mjs';
import { assertGodotProject, resolveResPath, toResPath, writeFileAtomic } from '../utils/paths.mjs';
import { findGodotBinary } from '../utils/godot-cli.mjs';
import { getOrCreateAuthToken, getTokenFilePath } from '../config.mjs';
import { pingBridge } from '../utils/bridge-client.mjs';
import {
  readProjectMetadata,
  removeProjectGodotSetting,
  setProjectGodotSetting,
} from '../utils/project-godot.mjs';

const PLUGIN_CFG_PATH = 'res://addons/godot_mcp_bridge/plugin.cfg';

function parsePackedStringArray(raw) {
  if (!raw || typeof raw !== 'string') return [];
  const match = raw.match(/^PackedStringArray\(([\s\S]*)\)$/);
  if (!match) return [];
  const items = [];
  const re = /"((?:\\.|[^"\\])*)"/g;
  let m;
  while ((m = re.exec(match[1])) !== null) {
    items.push(m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
  }
  return items;
}

function serializePackedStringArray(items) {
  const escaped = items.map((s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `PackedStringArray(${escaped.join(', ')})`;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADDON_SRC_DIR = path.resolve(__dirname, '..', '..', 'addons', 'godot_mcp_bridge');

const runningGames = new Map();

function resolveScenePath(root, scenePath) {
  const abs = resolveResPath(root, scenePath);
  if (!/\.(tscn|scn)$/i.test(abs)) {
    throw new Error('scenePath must point to a .tscn or .scn file inside the project.');
  }
  return toResPath(root, abs);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try { child.kill('SIGTERM'); } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

function activeManagedPid() {
  for (const child of runningGames.values()) {
    if (child && child.exitCode === null && !child.killed) return child.pid;
  }
  return null;
}

export const bridgeTools = [
  {
    name: 'bridge_status',
    domain: 'bridge',
    description: 'Check connection status of both the Godot Editor Plugin bridge (127.0.0.1:6550) and the Runtime Game Bridge (127.0.0.1:9090).',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    async handler() {
      const cfg = getConfig();
      const [editor, runtime] = await Promise.all([
        pingBridge(cfg.editorHost, cfg.editorPort),
        pingBridge(cfg.runtimeHost, cfg.runtimePort),
      ]);
      return {
        editor,
        runtime,
        managedProcessPid: activeManagedPid(),
      };
    },
  },
  {
    name: 'bridge_install',
    domain: 'bridge',
    description: 'Install the pure-GDScript godot_mcp_bridge addon into a Godot 4.8 project, enable it as an editor plugin, and optionally register the runtime autoload.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        enableEditorPlugin: { type: 'boolean', default: true },
        registerRuntimeAutoload: { type: 'boolean', default: true },
      },
    },
    async handler({ projectPath, enableEditorPlugin = true, registerRuntimeAutoload = true }) {
      const { root, projectFile } = assertGodotProject(projectPath);
      const destDir = resolveResPath(root, 'res://addons/godot_mcp_bridge');
      fs.mkdirSync(destDir, { recursive: true });

      const copied = [];
      for (const entry of fs.readdirSync(ADDON_SRC_DIR)) {
        const src = path.join(ADDON_SRC_DIR, entry);
        const dst = path.join(destDir, entry);
        if (fs.statSync(src).isFile()) {
          writeFileAtomic(dst, fs.readFileSync(src, 'utf8'));
          copied.push(`res://addons/godot_mcp_bridge/${entry}`);
        }
      }

      if (enableEditorPlugin) {
        const meta = readProjectMetadata(projectFile);
        const existing = parsePackedStringArray(meta.sections.editor_plugins?.enabled);
        if (!existing.includes(PLUGIN_CFG_PATH)) {
          existing.push(PLUGIN_CFG_PATH);
          setProjectGodotSetting(
            projectFile,
            'editor_plugins',
            'enabled',
            serializePackedStringArray(existing)
          );
        }
      }

      if (registerRuntimeAutoload) {
        setProjectGodotSetting(
          projectFile,
          'autoload',
          'McpRuntimeBridge',
          '"*res://addons/godot_mcp_bridge/runtime_bridge.gd"'
        );
      }

      // Pre-create the shared local auth token so the Godot editor addon and MCP client match with zero manual setup.
      getOrCreateAuthToken();

      return {
        installed: true,
        copied,
        editorPluginEnabled: enableEditorPlugin,
        runtimeAutoloadRegistered: registerRuntimeAutoload,
        tokenFile: getTokenFilePath(),
        note: 'If the Godot editor is already open, reload the project or enable "Godot MCP Bridge" in Project > Project Settings > Plugins.',
      };
    },
  },
  {
    name: 'bridge_uninstall',
    domain: 'bridge',
    description: 'Remove the godot_mcp_bridge addon and unregister its autoload from a Godot project.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
      },
    },
    async handler({ projectPath }) {
      const { root, projectFile } = assertGodotProject(projectPath);
      const destDir = resolveResPath(root, 'res://addons/godot_mcp_bridge');
      let dirRemoved = false;
      if (fs.existsSync(destDir)) {
        fs.rmSync(destDir, { recursive: true, force: true });
        dirRemoved = true;
      }
      const autoloadRemoved = removeProjectGodotSetting(projectFile, 'autoload', 'McpRuntimeBridge');
      const meta = readProjectMetadata(projectFile);
      const existing = parsePackedStringArray(meta.sections.editor_plugins?.enabled);
      let pluginDisabled = false;
      if (existing.includes(PLUGIN_CFG_PATH)) {
        const remaining = existing.filter((p) => p !== PLUGIN_CFG_PATH);
        if (remaining.length === 0) {
          removeProjectGodotSetting(projectFile, 'editor_plugins', 'enabled');
        } else {
          setProjectGodotSetting(
            projectFile,
            'editor_plugins',
            'enabled',
            serializePackedStringArray(remaining)
          );
        }
        pluginDisabled = true;
      }
      return { uninstalled: true, dirRemoved, autoloadRemoved, pluginDisabled };
    },
  },
  {
    name: 'project_run',
    domain: 'runtime',
    description: 'Launch the Godot project (optionally a specific scene, headless mode, or user CLI args after --) as a managed background process.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string', description: 'Optional res:// scene to run instead of main_scene.' },
        headless: { type: 'boolean', default: false },
        userArgs: {
          type: 'array',
          items: { type: 'string' },
          default: [],
          description: 'Optional arguments appended after -- (read via OS.get_cmdline_user_args(), e.g. ["--autostart", "--seed=42"]).',
        },
      },
    },
    async handler({ projectPath, scenePath = '', headless = false, userArgs = [] }) {
      const { root } = assertGodotProject(projectPath);
      const godot = findGodotBinary();
      if (!godot) {
        throw new Error('Godot executable not found. Set GODOT_PATH.');
      }

      const prev = runningGames.get(root);
      if (prev) {
        await stopChild(prev);
        runningGames.delete(root);
      }

      const args = ['--path', root];
      if (headless) args.push('--headless');
      if (scenePath) args.push(resolveScenePath(root, scenePath));
      if (Array.isArray(userArgs) && userArgs.length > 0) {
        args.push('--', ...userArgs.slice(0, 64).map((a) => String(a)));
      }

      const token = getOrCreateAuthToken();
      const child = spawn(godot, args, {
        cwd: root,
        detached: false,
        windowsHide: headless,
        stdio: 'ignore',
        env: { ...process.env, GODOT_MCP_TOKEN: token },
      });
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      runningGames.set(root, child);
      child.on('error', () => {
        if (runningGames.get(root) === child) runningGames.delete(root);
      });
      child.on('exit', () => {
        if (runningGames.get(root) === child) runningGames.delete(root);
      });

      return {
        started: true,
        pid: child.pid,
        binary: godot,
        args,
        note: 'Use bridge_status or game_get_state once the game finishes initializing.',
      };
    },
  },
  {
    name: 'project_stop',
    domain: 'runtime',
    description: 'Stop the managed Godot game process started by project_run.',
    inputSchema: {
      type: 'object',
      properties: {},
    },
    async handler() {
      const entries = [...runningGames.entries()];
      if (entries.length === 0) {
        return { stopped: false, reason: 'No managed game process is running.' };
      }
      const pids = [];
      for (const [root, child] of entries) {
        pids.push(child.pid);
        await stopChild(child);
        runningGames.delete(root);
      }
      return { stopped: true, pid: pids[0], pids };
    },
  },
];
