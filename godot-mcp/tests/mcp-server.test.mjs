import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = path.resolve(__dirname, '..', 'src', 'server.mjs');

function startServer(env = {}) {
  const child = spawn(process.execPath, [SERVER_PATH], {
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  const rl = readline.createInterface({ input: child.stdout });
  const pending = new Map();

  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  });

  const rpc = (id, method, params = {}) =>
    new Promise((resolve) => {
      pending.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  return {
    rpc,
    close: () => {
      child.stdin.end();
      child.kill();
    },
  };
}

test('MCP server works end-to-end in full mode (init, list, scene create/inspect, bridge install)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-mcp-e2e-'));
  fs.writeFileSync(
    path.join(dir, 'project.godot'),
    'config_version=5\n\n[application]\nconfig/name="E2E"\n',
    'utf8'
  );
  const srv = startServer({ GODOT_MCP_TOOL_MODE: 'full' });

  try {
    const init = await srv.rpc(1, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } });
    assert.equal(init.result.serverInfo.name, '@henzen3d/godot-mcp');

    const listed = await srv.rpc(2, 'tools/list');
    assert.ok(listed.result.tools.length >= 40, `Expected >=40 tools, got ${listed.result.tools.length}`);

    const created = await srv.rpc(3, 'tools/call', {
      name: 'scene_create',
      arguments: { projectPath: dir, scenePath: 'res://scenes/level.tscn', rootName: 'Level', rootType: 'Node2D' },
    });
    assert.equal(created.result.isError, false);
    const createdData = JSON.parse(created.result.content[0].text);
    assert.equal(createdData.created, true);

    const installed = await srv.rpc(4, 'tools/call', {
      name: 'bridge_install',
      arguments: { projectPath: dir },
    });
    assert.equal(installed.result.isError, false);
    assert.ok(fs.existsSync(path.join(dir, 'addons', 'godot_mcp_bridge', 'plugin.cfg')));
    assert.ok(fs.existsSync(path.join(dir, 'addons', 'godot_mcp_bridge', 'editor_server.gd')));
    assert.ok(fs.existsSync(path.join(dir, 'addons', 'godot_mcp_bridge', 'runtime_bridge.gd')));

    const uninstalled = await srv.rpc(5, 'tools/call', {
      name: 'bridge_uninstall',
      arguments: { projectPath: dir },
    });
    assert.equal(uninstalled.result.isError, false);
    assert.equal(fs.existsSync(path.join(dir, 'addons', 'godot_mcp_bridge')), false);
  } finally {
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bridge_install and bridge_uninstall preserve existing editor plugins', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-mcp-plugins-'));
  const existingPlugin = 'res://addons/gut/plugin.cfg';
  fs.writeFileSync(
    path.join(dir, 'project.godot'),
    `config_version=5\n\n[application]\nconfig/name="Plugins"\n\n[editor_plugins]\nenabled=PackedStringArray("${existingPlugin}")\n`,
    'utf8'
  );
  const srv = startServer({ GODOT_MCP_TOOL_MODE: 'full' });

  try {
    await srv.rpc(1, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } });
    const installed = await srv.rpc(2, 'tools/call', {
      name: 'bridge_install',
      arguments: { projectPath: dir },
    });
    assert.equal(installed.result.isError, false);
    const afterInstall = fs.readFileSync(path.join(dir, 'project.godot'), 'utf8');
    assert.ok(afterInstall.includes(existingPlugin), 'existing plugin must be preserved');
    assert.ok(afterInstall.includes('res://addons/godot_mcp_bridge/plugin.cfg'), 'bridge plugin must be added');

    const uninstalled = await srv.rpc(3, 'tools/call', {
      name: 'bridge_uninstall',
      arguments: { projectPath: dir },
    });
    assert.equal(uninstalled.result.isError, false);
    const unData = JSON.parse(uninstalled.result.content[0].text);
    assert.equal(unData.pluginDisabled, true);
    const afterUninstall = fs.readFileSync(path.join(dir, 'project.godot'), 'utf8');
    assert.ok(afterUninstall.includes(existingPlugin), 'existing plugin must survive uninstall');
    assert.equal(afterUninstall.includes('res://addons/godot_mcp_bridge/plugin.cfg'), false, 'bridge plugin must be removed');
  } finally {
    srv.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP server works in compact mode (godot_catalog + godot_call)', async () => {
  const srv = startServer({ GODOT_MCP_TOOL_MODE: 'compact' });
  try {
    const listed = await srv.rpc(1, 'tools/list');
    assert.deepEqual(
      listed.result.tools.map((t) => t.name).sort(),
      ['godot_call', 'godot_catalog']
    );

    const catalog = await srv.rpc(2, 'tools/call', {
      name: 'godot_catalog',
      arguments: { domain: 'editor' },
    });
    assert.equal(catalog.result.isError, false);
    const data = JSON.parse(catalog.result.content[0].text);
    assert.ok(data.total >= 10);
  } finally {
    srv.close();
  }
});
