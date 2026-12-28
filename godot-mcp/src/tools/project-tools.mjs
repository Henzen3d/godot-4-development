import fs from 'node:fs';
import path from 'node:path';
import {
  assertGodotProject,
  resolveResPath,
  toResPath,
  writeFileAtomic,
} from '../utils/paths.mjs';
import { getGodotVersion } from '../utils/godot-cli.mjs';
import {
  buildInputActionValue,
  readProjectMetadata,
  removeProjectGodotSetting,
  setProjectGodotSetting,
} from '../utils/project-godot.mjs';

const IGNORE_DIRS = new Set(['.godot', '.git', 'node_modules', '.import']);

export const projectTools = [
  {
    name: 'godot_detect_info',
    domain: 'project',
    description: 'Detect the Godot executable/version and read project.godot metadata (name, main scene, features, autoloads, InputMap actions).',
    inputSchema: {
      type: 'object',
      properties: {
        projectPath: { type: 'string', description: 'Absolute path to the Godot project directory (optional).' },
      },
    },
    async handler({ projectPath }) {
      const godot = await getGodotVersion();
      let project = null;
      if (projectPath) {
        const { root, projectFile } = assertGodotProject(projectPath);
        const meta = readProjectMetadata(projectFile);
        project = {
          root,
          configVersion: meta.configVersion,
          name: meta.name,
          mainScene: meta.mainScene,
          features: meta.features,
          autoloads: meta.autoloads,
          inputActions: meta.inputActions,
        };
      }
      return { godot, project };
    },
  },
  {
    name: 'project_list_files',
    domain: 'project',
    description: 'List files inside a Godot project (ignores .godot and .git), returning res:// paths.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        subDir: { type: 'string', description: 'Optional sub-directory (e.g. res://scenes).' },
        extensions: {
          type: 'array',
          items: { type: 'string' },
          description: 'Filter by extensions, e.g. [".gd", ".tscn"].',
        },
        maxResults: { type: 'integer', default: 300 },
      },
    },
    async handler({ projectPath, subDir = '', extensions = [], maxResults = 300 }) {
      const { root } = assertGodotProject(projectPath);
      const startDir = subDir ? resolveResPath(root, subDir) : root;
      const extSet = new Set(extensions.map((e) => (e.startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`)));
      const files = [];

      function walk(dir) {
        if (files.length >= maxResults) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (files.length >= maxResults) return;
          if (IGNORE_DIRS.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (extSet.size === 0 || extSet.has(path.extname(entry.name).toLowerCase())) {
            files.push(toResPath(root, full));
          }
        }
      }

      walk(startDir);
      return { count: files.length, truncated: files.length >= maxResults, files };
    },
  },
  {
    name: 'project_search',
    domain: 'project',
    description: 'Search text or regex across project text files (.gd, .tscn, .tres, .gdshader, .godot, .cfg).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'query'],
      properties: {
        projectPath: { type: 'string' },
        query: { type: 'string' },
        isRegex: { type: 'boolean', default: false },
        caseSensitive: { type: 'boolean', default: false },
        extensions: {
          type: 'array',
          items: { type: 'string' },
          default: ['.gd', '.tscn', '.tres', '.gdshader', '.godot', '.cfg'],
        },
        maxMatches: { type: 'integer', default: 100 },
      },
    },
    async handler({
      projectPath,
      query,
      isRegex = false,
      caseSensitive = false,
      extensions = ['.gd', '.tscn', '.tres', '.gdshader', '.godot', '.cfg'],
      maxMatches = 100,
    }) {
      const { root } = assertGodotProject(projectPath);
      const extSet = new Set(extensions.map((e) => (e.startsWith('.') ? e.toLowerCase() : `.${e.toLowerCase()}`)));
      const flags = caseSensitive ? 'g' : 'gi';
      const matcher = isRegex ? new RegExp(query, flags) : null;
      const needle = caseSensitive ? query : query.toLowerCase();
      const matches = [];

      function walk(dir) {
        if (matches.length >= maxMatches) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (matches.length >= maxMatches) return;
          if (IGNORE_DIRS.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (extSet.has(path.extname(entry.name).toLowerCase())) {
            const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
              if (matches.length >= maxMatches) return;
              const line = lines[i];
              const hit = matcher
                ? (matcher.lastIndex = 0, matcher.test(line))
                : (caseSensitive ? line : line.toLowerCase()).includes(needle);
              if (hit) {
                matches.push({
                  file: toResPath(root, full),
                  line: i + 1,
                  text: line.trim(),
                });
              }
            }
          }
        }
      }

      walk(root);
      return { count: matches.length, truncated: matches.length >= maxMatches, matches };
    },
  },
  {
    name: 'project_read_file',
    domain: 'project',
    description: 'Read a text file inside res:// with optional line range.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'filePath'],
      properties: {
        projectPath: { type: 'string' },
        filePath: { type: 'string', description: 'res:// path or project-relative path.' },
        startLine: { type: 'integer', default: 1 },
        endLine: { type: 'integer' },
      },
    },
    async handler({ projectPath, filePath, startLine = 1, endLine }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, filePath);
      const text = fs.readFileSync(abs, 'utf8');
      const lines = text.split(/\r?\n/);
      const from = Math.max(1, startLine) - 1;
      const to = endLine ? Math.min(lines.length, endLine) : lines.length;
      return {
        file: toResPath(root, abs),
        totalLines: lines.length,
        startLine: from + 1,
        endLine: to,
        content: lines.slice(from, to).join('\n'),
      };
    },
  },
  {
    name: 'project_write_file',
    domain: 'project',
    description: 'Atomically create or overwrite a text file inside res://.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'filePath', 'content'],
      properties: {
        projectPath: { type: 'string' },
        filePath: { type: 'string' },
        content: { type: 'string' },
      },
    },
    async handler({ projectPath, filePath, content }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, filePath);
      writeFileAtomic(abs, content);
      return { written: true, file: toResPath(root, abs), bytes: Buffer.byteLength(content, 'utf8') };
    },
  },
  {
    name: 'project_edit_file',
    domain: 'project',
    description: 'Make a surgical exact-match text replacement inside a file under res://.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'filePath', 'target', 'replacement'],
      properties: {
        projectPath: { type: 'string' },
        filePath: { type: 'string' },
        target: { type: 'string' },
        replacement: { type: 'string' },
        replaceAll: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, filePath, target, replacement, replaceAll = false }) {
      if (typeof target !== 'string' || target.length === 0) {
        throw new Error('target must be a non-empty string.');
      }
      if (typeof replacement !== 'string') {
        throw new Error('replacement must be a string.');
      }
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, filePath);
      const raw = fs.readFileSync(abs, 'utf8');
      const firstIdx = raw.indexOf(target);
      if (firstIdx === -1) {
        throw new Error(`Target snippet not found in ${toResPath(root, abs)}.`);
      }
      const next = replaceAll
        ? raw.split(target).join(replacement)
        : raw.slice(0, firstIdx) + replacement + raw.slice(firstIdx + target.length);
      writeFileAtomic(abs, next);
      return { edited: true, file: toResPath(root, abs) };
    },
  },
  {
    name: 'project_get_settings',
    domain: 'project',
    description: 'Read parsed sections and keys from project.godot.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        section: { type: 'string', description: 'Optional section name (e.g. application, autoload, display, input).' },
      },
    },
    async handler({ projectPath, section }) {
      const { projectFile } = assertGodotProject(projectPath);
      const meta = readProjectMetadata(projectFile);
      if (section) {
        return { section, values: meta.sections[section] || {} };
      }
      return { sections: meta.sections };
    },
  },
  {
    name: 'project_set_setting',
    domain: 'project',
    description: 'Surgically set or remove a setting inside project.godot without touching unrelated sections.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'section', 'key'],
      properties: {
        projectPath: { type: 'string' },
        section: { type: 'string' },
        key: { type: 'string' },
        value: { type: 'string', description: 'Serialized Godot value (e.g. "\\"res://scenes/main.tscn\\""). Omit with remove=true.' },
        remove: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, section, key, value, remove = false }) {
      const { projectFile } = assertGodotProject(projectPath);
      if (remove) {
        const removed = removeProjectGodotSetting(projectFile, section, key);
        return { removed, section, key };
      }
      if (typeof value !== 'string') {
        throw new Error('value is required unless remove=true.');
      }
      setProjectGodotSetting(projectFile, section, key, value);
      return { updated: true, section, key, value };
    },
  },
  {
    name: 'input_map_list',
    domain: 'project',
    description: 'List all InputMap actions currently configured in project.godot.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
      },
    },
    async handler({ projectPath }) {
      const { projectFile } = assertGodotProject(projectPath);
      const meta = readProjectMetadata(projectFile);
      return {
        actions: meta.inputActions,
        details: meta.sections.input || {},
      };
    },
  },
  {
    name: 'input_map_set_action',
    domain: 'project',
    description: 'Create or replace an InputMap action in project.godot with keyboard, mouse, or joypad bindings.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'actionName', 'bindings'],
      properties: {
        projectPath: { type: 'string' },
        actionName: { type: 'string', description: 'e.g. move_left, jump, interact.' },
        deadzone: { type: 'number', default: 0.2 },
        bindings: {
          type: 'array',
          description: 'Key names like "a", "space", "left", "f1", or objects like {"type":"mouse","button":1} / {"type":"joypad_button","button":0}.',
          items: {},
        },
      },
    },
    async handler({ projectPath, actionName, deadzone = 0.2, bindings }) {
      const { projectFile } = assertGodotProject(projectPath);
      const serialized = buildInputActionValue(bindings, { deadzone });
      setProjectGodotSetting(projectFile, 'input', actionName, serialized);
      return { updated: true, actionName, deadzone, bindingsCount: bindings.length };
    },
  },
];
