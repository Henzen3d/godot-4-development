import fs from 'node:fs';
import path from 'node:path';
import { assertGodotProject, resolveResPath, toResPath } from '../utils/paths.mjs';
import { parseGodotDiagnostics, runGodotCli } from '../utils/godot-cli.mjs';

export const scriptTools = [
  {
    name: 'script_validate',
    domain: 'script',
    description: 'Statically validate a GDScript file (syntax and type checking) using Godot headless --check-only.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scriptPath'],
      properties: {
        projectPath: { type: 'string' },
        scriptPath: { type: 'string', description: 'e.g. res://scripts/player.gd' },
      },
    },
    async handler({ projectPath, scriptPath }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scriptPath);
      const resPath = toResPath(root, abs);
      const res = await runGodotCli(
        ['--headless', '--path', root, '--check-only', '--script', resPath],
        { cwd: root }
      );
      const diagnostics = parseGodotDiagnostics(`${res.stdout}\n${res.stderr}`);
      return {
        valid: res.ok && diagnostics.every((d) => d.severity !== 'error'),
        script: resPath,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        diagnostics,
        rawOutput: `${res.stdout}\n${res.stderr}`.trim(),
      };
    },
  },
  {
    name: 'project_diagnostics',
    domain: 'diagnostics',
    description: 'Run a headless Godot import/check pass and collect project errors and warnings.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        reimport: { type: 'boolean', default: false, description: 'Use --import to refresh assets/class_name cache.' },
      },
    },
    async handler({ projectPath, reimport = false }) {
      const { root } = assertGodotProject(projectPath);
      const args = reimport
        ? ['--headless', '--path', root, '--import', '--quit']
        : ['--headless', '--path', root, '--editor', '--quit'];
      const res = await runGodotCli(args, { cwd: root });
      const diagnostics = parseGodotDiagnostics(`${res.stdout}\n${res.stderr}`);
      return {
        ok: res.ok,
        errorCount: diagnostics.filter((d) => d.severity === 'error').length,
        warningCount: diagnostics.filter((d) => d.severity === 'warning').length,
        diagnostics,
        durationMs: res.durationMs,
      };
    },
  },
  {
    name: 'project_run_tests',
    domain: 'testing',
    description: 'Run automated headless tests (auto-detects GUT, gdUnit4, or executes a custom test script).',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        framework: { type: 'string', enum: ['auto', 'gut', 'gdunit4', 'script'], default: 'auto' },
        testScript: { type: 'string', description: 'res:// path when framework="script".' },
        testDir: { type: 'string', default: 'res://tests' },
      },
    },
    async handler({ projectPath, framework = 'auto', testScript = '', testDir = 'res://tests' }) {
      const { root } = assertGodotProject(projectPath);
      let selected = framework;
      if (selected === 'auto') {
        if (fs.existsSync(path.join(root, 'addons', 'gut', 'gut_cmdln.gd'))) selected = 'gut';
        else if (fs.existsSync(path.join(root, 'addons', 'gdUnit4', 'bin', 'GdUnitCmdTool.gd'))) selected = 'gdunit4';
        else selected = 'script';
      }

      let args;
      if (selected === 'gut') {
        args = ['--headless', '--path', root, '-s', 'addons/gut/gut_cmdln.gd', `-gdir=${testDir}`, '-gexit'];
      } else if (selected === 'gdunit4') {
        args = ['--headless', '--path', root, '-s', 'addons/gdUnit4/bin/GdUnitCmdTool.gd', '-a', testDir];
      } else {
        if (!testScript) {
          throw new Error('No GUT or gdUnit4 addon detected. Provide testScript (res://...) to run a custom headless test script.');
        }
        const abs = resolveResPath(root, testScript);
        args = ['--headless', '--path', root, '--script', toResPath(root, abs)];
      }

      const res = await runGodotCli(args, { cwd: root });
      const combined = `${res.stdout}\n${res.stderr}`.trim();
      return {
        framework: selected,
        ok: res.ok,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        diagnostics: parseGodotDiagnostics(combined),
        output: combined,
      };
    },
  },
  {
    name: 'godot_run_headless_script',
    domain: 'script',
    description: 'Execute a GDScript SceneTree/MainLoop script headlessly inside the project.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scriptPath'],
      properties: {
        projectPath: { type: 'string' },
        scriptPath: { type: 'string' },
        extraArgs: { type: 'array', items: { type: 'string' }, default: [] },
      },
    },
    async handler({ projectPath, scriptPath, extraArgs = [] }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scriptPath);
      const safeExtra = Array.isArray(extraArgs) ? extraArgs.slice(0, 64).map(String) : [];
      const res = await runGodotCli(
        [
          '--headless', '--path', root, '--script', toResPath(root, abs),
          ...(safeExtra.length > 0 ? ['--', ...safeExtra] : []),
        ],
        { cwd: root }
      );
      return {
        ok: res.ok,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        stdout: res.stdout,
        stderr: res.stderr,
      };
    },
  },
  {
    name: 'project_export',
    domain: 'export',
    description: 'Export a Godot project using a configured preset in export_presets.cfg.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'presetName', 'outputPath'],
      properties: {
        projectPath: { type: 'string' },
        presetName: { type: 'string' },
        outputPath: { type: 'string' },
        mode: { type: 'string', enum: ['release', 'debug'], default: 'release' },
      },
    },
    async handler({ projectPath, presetName, outputPath, mode = 'release' }) {
      const { root } = assertGodotProject(projectPath);
      const flag = mode === 'debug' ? '--export-debug' : '--export-release';
      const resolvedOut = resolveResPath(root, outputPath);
      fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
      const res = await runGodotCli(
        ['--headless', '--path', root, flag, presetName, resolvedOut],
        { cwd: root, timeoutMs: 180000 }
      );
      return {
        ok: res.ok,
        presetName,
        mode,
        outputPath: resolvedOut,
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        diagnostics: parseGodotDiagnostics(`${res.stdout}\n${res.stderr}`),
        stderr: res.stderr.trim(),
      };
    },
  },
];
