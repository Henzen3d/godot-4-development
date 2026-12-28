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
    serverVersion: '2.12.0',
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

export function debugLog(msg, ...args) {
  if (getConfig().debug) {
    process.stderr.write(`[godot-mcp] ${msg} ${args.map(String).join(' ')}\n`);
  }
}
