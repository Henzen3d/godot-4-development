import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Runtime configuration read from environment variables.
 * All defaults are safe for local development on Windows/macOS/Linux.
 */
export function getConfig() {
  const mode = (process.env.GODOT_MCP_TOOL_MODE || 'full').toLowerCase() === 'compact'
    ? 'compact'
    : 'full';

  const rawAllowed = process.env.GODOT_MCP_ALLOWED_DIRS || '';
  const sep = process.platform === 'win32' ? /[;,]/ : /[:,]/;
  const allowedDirs = rawAllowed
    .split(sep)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => path.resolve(entry));

  return {
    serverName: '@henzen3d/godot-mcp',
    serverVersion: '2.12.1',
    protocolVersion: '2025-03-26',
    toolMode: mode,
    godotPath: process.env.GODOT_PATH?.trim() || '',
    allowedDirs,
    authToken: process.env.GODOT_MCP_TOKEN?.trim() || '',
    editorHost: '127.0.0.1',
    editorPort: parsePort(process.env.GODOT_MCP_EDITOR_PORT, 6550),
    runtimeHost: '127.0.0.1',
    runtimePort: parsePort(process.env.GODOT_MCP_RUNTIME_PORT, 9090),
    bridgeTimeoutMs: parsePositiveInt(process.env.GODOT_MCP_BRIDGE_TIMEOUT_MS, 10000),
    cliTimeoutMs: parsePositiveInt(process.env.GODOT_MCP_CLI_TIMEOUT_MS, 60000),
    debug: process.env.GODOT_MCP_DEBUG === 'true' || process.env.DEBUG === 'true',
  };
}

function parsePort(value, fallback) {
  const n = Number.parseInt(value || '', 10);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : fallback;
}

function parsePositiveInt(value, fallback) {
  const n = Number.parseInt(value || '', 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function getTokenFilePath() {
  const overridePath = process.env.GODOT_MCP_TOKEN_FILE?.trim();
  if (overridePath) return path.resolve(overridePath);
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA?.trim();
    if (appData) return path.join(appData, 'godot-mcp', 'token');
    const userProfile = process.env.USERPROFILE?.trim() || os.homedir();
    return path.join(userProfile, '.godot-mcp', 'token');
  }
  const xdg = process.env.XDG_CONFIG_HOME?.trim();
  if (xdg) return path.join(xdg, 'godot-mcp', 'token');
  return path.join(os.homedir(), '.config', 'godot-mcp', 'token');
}

/**
 * Resolve the shared bridge auth token without requiring manual user setup:
 * 1. GODOT_MCP_TOKEN env var (explicit override)
 * 2. Shared user-local token file (created with 0600 permissions if absent)
 */
export function getOrCreateAuthToken() {
  const envToken = process.env.GODOT_MCP_TOKEN?.trim();
  if (envToken) return envToken;

  const tokenFile = getTokenFilePath();
  try {
    if (fs.existsSync(tokenFile)) {
      const existing = fs.readFileSync(tokenFile, 'utf8').trim();
      if (existing.length >= 16) return existing;
    }
  } catch {
    // Fall through to regeneration attempt.
  }

  const token = crypto.randomBytes(16).toString('hex');
  try {
    const dir = path.dirname(tokenFile);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${tokenFile}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    const fd = fs.openSync(tmp, 'wx', 0o600);
    try {
      fs.writeFileSync(fd, token, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, tokenFile);
    return token;
  } catch {
    // If another process created the file concurrently, prefer it.
    try {
      const existing = fs.readFileSync(tokenFile, 'utf8').trim();
      if (existing.length >= 16) return existing;
    } catch {
      // Ignore and fall back to ephemeral token.
    }
    return token;
  }
}

export function debugLog(msg, ...args) {
  if (getConfig().debug) {
    process.stderr.write(`[godot-mcp] ${msg} ${args.map(String).join(' ')}\n`);
  }
}
