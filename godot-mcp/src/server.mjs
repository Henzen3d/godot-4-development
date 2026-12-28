#!/usr/bin/env node
import readline from 'node:readline';
import { debugLog, getConfig } from './config.mjs';
import { invokeTool, listTools } from './tools/index.mjs';

/**
 * Zero-dependency MCP server using JSON-RPC 2.0 over stdio (NDJSON framing).
 * Compatible with Claude Code, Codex, Cursor, Antigravity, Gemini CLI, VS Code Copilot, and Hermes.
 */
function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function sendResult(id, result) {
  send({ jsonrpc: '2.0', id, result });
}

function sendError(id, code, message, data = undefined) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  send({ jsonrpc: '2.0', id, error });
}

async function handleRequest(msg) {
  if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) {
    sendError(null, -32600, 'Invalid Request: expected a JSON object.');
    return;
  }
  const cfg = getConfig();
  const { id, method, params = {} } = msg;

  // Notifications have no id and expect no response.
  if (id === undefined || id === null) {
    debugLog('notification:', method);
    return;
  }
  if (typeof method !== 'string') {
    sendError(id, -32600, 'Invalid Request: method must be a string.');
    return;
  }

  try {
    switch (method) {
      case 'initialize':
        sendResult(id, {
          protocolVersion: cfg.protocolVersion,
          capabilities: {
            tools: { listChanged: false },
          },
          serverInfo: {
            name: cfg.serverName,
            version: cfg.serverVersion,
          },
        });
        break;

      case 'ping':
        sendResult(id, {});
        break;

      case 'tools/list':
        sendResult(id, { tools: listTools(cfg.toolMode) });
        break;

      case 'tools/call': {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        if (!toolName || typeof toolName !== 'string') {
          sendError(id, -32602, 'Invalid params: tool "name" is required.');
          return;
        }
        try {
          const data = await invokeTool(toolName, toolArgs, cfg.toolMode);
          sendResult(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify(data, null, 2),
              },
            ],
            isError: false,
          });
        } catch (toolErr) {
          sendResult(id, {
            content: [
              {
                type: 'text',
                text: JSON.stringify({ error: toolErr.message }, null, 2),
              },
            ],
            isError: true,
          });
        }
        break;
      }

      case 'resources/list':
        sendResult(id, { resources: [] });
        break;

      case 'prompts/list':
        sendResult(id, { prompts: [] });
        break;

      default:
        sendError(id, -32601, `Method not found: ${method}`);
    }
  } catch (err) {
    debugLog('handler error:', err.message);
    sendError(id, -32603, err.message || 'Internal server error');
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    sendError(null, -32700, `Parse error: ${err.message}`);
    return;
  }
  Promise.resolve(handleRequest(parsed)).catch((err) => {
    debugLog('unhandled request error:', err);
    const reqId = parsed && typeof parsed === 'object' && 'id' in parsed ? parsed.id : null;
    sendError(reqId, -32603, err?.message || 'Internal server error');
  });
});

rl.on('close', () => {
  process.exit(0);
});

debugLog(`started (${getConfig().toolMode} mode)`);
