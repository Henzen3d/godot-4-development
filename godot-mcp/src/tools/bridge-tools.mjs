import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { getConfig } from '../config.mjs';
import { assertGodotProject, writeFileAtomic } from '../utils/paths.mjs';
import { findGodotBinary } from '../utils/godot-cli.mjs';
import { pingBridge } from '../utils/bridge-client.mjs';
import {
  removeProjectGodotSetting,
  setProjectGodotSetting,
} from '../utils/project-godot.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADDON_SRC_DIR = path.resolve(__dirname, '..', '..', 'addons', 'godot_mcp_bridge');

let runningGameProcess = null;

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
        managedProcessPid: runningGameProcess && !runningGameProcess.killed ? runningGameProcess.pid : null,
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
      const destDir = path.join(root, 'addons', 'godot_mcp_bridge');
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
        const pluginPath = 'res://addons/godot_mcp_bridge/plugin.cfg';
        const raw = fs.readFileSync(projectFile, 'utf8');
        if (!raw.includes(pluginPath)) {
          setProjectGodotSetting(
            projectFile,
            'editor_plugins',
            'enabled',
            `PackedStringArray("${pluginPath}")`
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

      return {
        installed: true,
        copied,
        editorPluginEnabled: enableEditorPlugin,
        runtimeAutoloadRegistered: registerRuntimeAutoload,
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
      const destDir = path.join(root, 'addons', 'godot_mcp_bridge');
      let dirRemoved = false;
      if (fs.existsSync(destDir)) {
        fs.rmSync(destDir, { recursive: true, force: true });
        dirRemoved = true;
      }
      const autoloadRemoved = removeProjectGodotSetting(projectFile, 'autoload', 'McpRuntimeBridge');
      return { uninstalled: true, dirRemoved, autoloadRemoved };
    },
  },
  {
    name: 'project_run',
    domain: 'runtime',
    description: 'Launch the Godot project (optionally a specific scene or headless mode) as a managed background process.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string', description: 'Optional res:// scene to run instead of main_scene.' },
        headless: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, scenePath = '', headless = false }) {
      const { root } = assertGodotProject(projectPath);
      const godot = findGodotBinary();
      if (!godot) {
        throw new Error('Godot executable not found. Set GODOT_PATH.');
      }

      if (runningGameProcess && !runningGameProcess.killed) {
        runningGameProcess.kill('SIGTERM');
        runningGameProcess = null;
      }

      const args = ['--path', root];
      if (headless) args.push('--headless');
      if (scenePath) args.push(scenePath);

      const child = spawn(godot, args, {
        cwd: root,
        detached: false,
        windowsHide: headless,
        stdio: 'ignore',
      });
      runningGameProcess = child;
      child.on('exit', () => {
        if (runningGameProcess === child) runningGameProcess = null;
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
      if (!runningGameProcess || runningGameProcess.killed) {
        return { stopped: false, reason: 'No managed game process is running.' };
      }
      const pid = runningGameProcess.pid;
      runningGameProcess.kill('SIGTERM');
      runningGameProcess = null;
      return { stopped: true, pid };
    },
  },
];
