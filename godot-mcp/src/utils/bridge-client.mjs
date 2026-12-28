import net from 'node:net';
import { getConfig, getOrCreateAuthToken } from '../config.mjs';

let nextRequestId = 1;

/**
 * Sends a single NDJSON JSON-RPC 2.0 request to the Godot Editor Plugin or Runtime Bridge.
 * Both Godot-side servers listen strictly on 127.0.0.1 using newline-delimited JSON.
 */
export function callBridge({ host, port, method, params = {}, timeoutMs = undefined }) {
  const cfg = getConfig();
  const effectiveTimeout = timeoutMs ?? cfg.bridgeTimeoutMs;
  const id = nextRequestId++;
  const reqObj = { jsonrpc: '2.0', id, method, params };
  const token = cfg.authToken || getOrCreateAuthToken();
  if (token) reqObj.token = token;
  const payload = JSON.stringify(reqObj) + '\n';

  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port });
    let buffer = '';
    let settled = false;

    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (err) reject(err);
      else resolve(result);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Bridge timeout after ${effectiveTimeout}ms calling "${method}" at ${host}:${port}`));
    }, effectiveTimeout);

    socket.setEncoding('utf8');

    socket.on('connect', () => {
      socket.write(payload);
    });

    socket.on('data', (chunk) => {
      buffer += chunk;
      if (buffer.length > 8 * 1024 * 1024) {
        finish(new Error('Godot bridge response exceeded 8 MiB limit.'));
        return;
      }
      let idx;
      while ((idx = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;

        try {
          const msg = JSON.parse(line);
          if (msg.error) {
            const errMsg = msg.error.message || JSON.stringify(msg.error);
            finish(new Error(`Godot bridge error (${msg.error.code ?? -1}): ${errMsg}`));
          } else {
            finish(null, msg.result);
          }
        } catch (parseErr) {
          finish(new Error(`Invalid JSON response from Godot bridge: ${parseErr.message}`));
        }
        return;
      }
    });

    socket.on('error', (err) => {
      finish(
        new Error(
          `Cannot connect to Godot bridge at ${host}:${port} (${err.code || err.message}). ` +
          `Make sure the addon is enabled / game is running.`
        )
      );
    });

    socket.on('end', () => {
      if (!settled) {
        finish(new Error(`Godot bridge closed connection before replying to "${method}".`));
      }
    });
  });
}

export async function pingBridge(host, port, timeoutMs = 1500) {
  try {
    const res = await callBridge({ host, port, method: 'ping', params: {}, timeoutMs });
    return { connected: true, host, port, info: res };
  } catch (err) {
    return { connected: false, host, port, error: err.message };
  }
}

export function callEditorBridge(method, params = {}, timeoutMs = undefined) {
  const cfg = getConfig();
  return callBridge({ host: cfg.editorHost, port: cfg.editorPort, method, params, timeoutMs });
}

export function callRuntimeBridge(method, params = {}, timeoutMs = undefined) {
  const cfg = getConfig();
  return callBridge({ host: cfg.runtimeHost, port: cfg.runtimePort, method, params, timeoutMs });
}
