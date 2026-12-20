import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { getConfig } from '../config.mjs';

const WINDOWS_CANDIDATES = [
  'godot',
  'godot4',
  'Godot_v4.8-stable_win64_console.exe',
  'Godot_v4.8-stable_win64.exe',
  'Godot_v4.7-stable_win64_console.exe',
  'Godot_v4.6-stable_win64_console.exe',
  'C:\\Program Files\\Godot\\Godot.exe',
  'C:\\Program Files\\Godot\\godot.exe',
  'C:\\Godot\\Godot.exe',
];

const POSIX_CANDIDATES = [
  'godot',
  'godot4',
  '/Applications/Godot.app/Contents/MacOS/Godot',
  '/usr/local/bin/godot',
  '/usr/bin/godot',
  '/snap/bin/godot-4',
];

/**
 * Attempts to locate the Godot executable using GODOT_PATH, PATH, or common install folders.
 */
export function findGodotBinary(overridePath = '') {
  const cfg = getConfig();
  const candidates = [];

  if (overridePath) candidates.push(overridePath);
  if (cfg.godotPath) candidates.push(cfg.godotPath);

  if (process.platform === 'win32') {
    candidates.push(...WINDOWS_CANDIDATES);
    const localAppData = process.env.LOCALAPPDATA;
    if (localAppData) {
      candidates.push(path.join(localAppData, 'Programs', 'Godot', 'Godot.exe'));
      candidates.push(path.join(localAppData, 'Microsoft', 'WinGet', 'Links', 'godot.exe'));
    }
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    if (fs.existsSync(programFiles)) {
      try {
        for (const entry of fs.readdirSync(programFiles)) {
          if (/godot/i.test(entry)) {
            const sub = path.join(programFiles, entry);
            if (fs.statSync(sub).isDirectory()) {
              for (const f of fs.readdirSync(sub)) {
                if (/godot.*\.exe$/i.test(f)) {
                  candidates.push(path.join(sub, f));
                }
              }
            }
          }
        }
      } catch {
        // Ignore permission errors scanning Program Files
      }
    }
  } else {
    candidates.push(...POSIX_CANDIDATES);
  }

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) || candidate.includes(path.sep)) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } else {
      const found = findOnPath(candidate);
      if (found) return found;
    }
  }
  return null;
}

function findOnPath(binName) {
  const envPath = process.env.PATH || '';
  const dirs = envPath.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32'
    ? (path.extname(binName) ? [''] : ['.exe', '.cmd', '.bat', ''])
    : [''];

  for (const dir of dirs) {
    for (const ext of exts) {
      const full = path.join(dir, binName + ext);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        return full;
      }
    }
  }
  return null;
}

/**
 * Executes Godot CLI safely with timeout and captured stdout/stderr.
 */
export function runGodotCli(args, { binaryPath = '', cwd = undefined, timeoutMs = undefined } = {}) {
  const cfg = getConfig();
  const godot = findGodotBinary(binaryPath);
  if (!godot) {
    throw new Error(
      'Godot executable not found. Set the GODOT_PATH environment variable to your Godot 4.8 binary.'
    );
  }

  const effectiveTimeout = timeoutMs ?? cfg.cliTimeoutMs;

  return new Promise((resolve) => {
    const start = Date.now();
    const child = spawn(godot, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, effectiveTimeout);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: -1,
        stdout,
        stderr: `${stderr}\n${err.message}`.trim(),
        timedOut,
        durationMs: Date.now() - start,
        binary: godot,
        args,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({
        ok: code === 0 && !timedOut,
        exitCode: code ?? -1,
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - start,
        binary: godot,
        args,
      });
    });
  });
}

export async function getGodotVersion(binaryPath = '') {
  const godot = findGodotBinary(binaryPath);
  if (!godot) {
    return { found: false, binary: null, version: null };
  }
  const res = await runGodotCli(['--version'], { binaryPath: godot, timeoutMs: 10000 });
  const versionLine = (res.stdout || res.stderr).trim().split(/\r?\n/)[0] || null;
  return {
    found: true,
    binary: godot,
    version: versionLine,
    ok: res.ok,
  };
}

/**
 * Parses Godot stderr/stdout into structured diagnostics (errors and warnings).
 */
export function parseGodotDiagnostics(output) {
  const lines = output.split(/\r?\n/);
  const diagnostics = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(ERROR|SCRIPT ERROR|PARSE ERROR):/i.test(line)) {
      const next = lines[i + 1] || '';
      const locMatch = next.match(/at:\s*(.+?)\s*\((res:\/\/[^:)]+):(\d+)\)/i);
      diagnostics.push({
        severity: 'error',
        message: line.trim(),
        location: locMatch ? `${locMatch[2]}:${locMatch[3]}` : null,
        context: locMatch ? locMatch[1] : null,
      });
    } else if (/^WARNING:/i.test(line)) {
      const next = lines[i + 1] || '';
      const locMatch = next.match(/at:\s*(.+?)\s*\((res:\/\/[^:)]+):(\d+)\)/i);
      diagnostics.push({
        severity: 'warning',
        message: line.trim(),
        location: locMatch ? `${locMatch[2]}:${locMatch[3]}` : null,
        context: locMatch ? locMatch[1] : null,
      });
    }
  }

  return diagnostics;
}
