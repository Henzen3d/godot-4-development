import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getOrCreateAuthToken } from '../src/config.mjs';
import { callBridge, pingBridge } from '../src/utils/bridge-client.mjs';

test('bridge client talks NDJSON JSON-RPC 2.0 to a loopback mock server', async () => {
  const server = net.createServer((socket) => {
    let buf = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      buf += chunk;
      const idx = buf.indexOf('\n');
      if (idx === -1) return;
      const req = JSON.parse(buf.slice(0, idx));
      if (req.method === 'ping') {
        socket.write('\n' + JSON.stringify({ jsonrpc: '2.0', id: req.id, result: { role: 'editor', godotVersion: '4.8-stable' } }) + '\n');
      } else if (req.method === 'fail_me') {
        socket.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, error: { code: -32001, message: 'No scene open' } }) + '\n');
      }
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const ping = await pingBridge('127.0.0.1', port);
    assert.equal(ping.connected, true, `ping failed: ${ping.error}`);
    assert.equal(ping.info.godotVersion, '4.8-stable');

    await assert.rejects(
      () => callBridge({ host: '127.0.0.1', port, method: 'fail_me' }),
      /No scene open/
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('getOrCreateAuthToken creates and reuses a shared token file when GODOT_MCP_TOKEN is unset', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-mcp-tok-'));
  const tokenFile = path.join(tmpDir, 'token');
  const prevToken = process.env.GODOT_MCP_TOKEN;
  const prevFile = process.env.GODOT_MCP_TOKEN_FILE;
  delete process.env.GODOT_MCP_TOKEN;
  process.env.GODOT_MCP_TOKEN_FILE = tokenFile;
  try {
    const first = getOrCreateAuthToken();
    assert.equal(first.length, 32);
    assert.equal(fs.existsSync(tokenFile), true);
    const second = getOrCreateAuthToken();
    assert.equal(second, first);
    process.env.GODOT_MCP_TOKEN = 'explicit-override-token';
    assert.equal(getOrCreateAuthToken(), 'explicit-override-token');
  } finally {
    if (prevToken === undefined) delete process.env.GODOT_MCP_TOKEN;
    else process.env.GODOT_MCP_TOKEN = prevToken;
    if (prevFile === undefined) delete process.env.GODOT_MCP_TOKEN_FILE;
    else process.env.GODOT_MCP_TOKEN_FILE = prevFile;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
