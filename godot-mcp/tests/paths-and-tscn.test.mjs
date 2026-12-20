import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resolveResPath, toResPath } from '../src/utils/paths.mjs';
import {
  buildInputActionValue,
  readProjectMetadata,
  removeProjectGodotSetting,
  setProjectGodotSetting,
} from '../src/utils/project-godot.mjs';
import {
  addNodeToTscn,
  buildTres,
  buildTscn,
  parseTscn,
  removeNodeFromTscn,
  setNodePropertyInTscn,
} from '../src/utils/tscn.mjs';

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-mcp-test-'));
  fs.writeFileSync(
    path.join(dir, 'project.godot'),
    [
      'config_version=5',
      '',
      '[application]',
      'config/name="DemoGame"',
      'run/main_scene="res://scenes/main.tscn"',
      'config/features=PackedStringArray("4.8", "Forward Plus")',
      '',
    ].join('\n'),
    'utf8'
  );
  return dir;
}

test('resolveResPath allows res:// files and blocks traversal', () => {
  const dir = makeTempProject();
  try {
    const inside = resolveResPath(dir, 'res://scripts/player.gd');
    assert.equal(toResPath(dir, inside), 'res://scripts/player.gd');
    assert.throws(() => resolveResPath(dir, 'res://../../etc/passwd'), /traversal/i);
    assert.throws(() => resolveResPath(dir, '../outside.gd'), /traversal/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('project.godot metadata, settings, and InputMap actions round-trip', () => {
  const dir = makeTempProject();
  const projectFile = path.join(dir, 'project.godot');
  try {
    const inputVal = buildInputActionValue(['space', { type: 'joypad_button', button: 0 }], { deadzone: 0.25 });
    setProjectGodotSetting(projectFile, 'input', 'jump', inputVal);
    setProjectGodotSetting(projectFile, 'autoload', 'GameState', '"*res://autoload/game_state.gd"');

    const meta = readProjectMetadata(projectFile);
    assert.equal(meta.name, 'DemoGame');
    assert.equal(meta.mainScene, 'res://scenes/main.tscn');
    assert.ok(meta.inputActions.includes('jump'));
    assert.equal(meta.autoloads.GameState, '*res://autoload/game_state.gd');

    assert.equal(removeProjectGodotSetting(projectFile, 'input', 'jump'), true);
    const after = readProjectMetadata(projectFile);
    assert.ok(!after.inputActions.includes('jump'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('tscn create/add/set/remove omits deprecated load_steps and preserves structure', () => {
  const dir = makeTempProject();
  const sceneFile = path.join(dir, 'main.tscn');
  try {
    const initial = buildTscn({ rootName: 'Main', rootType: 'Node2D', scriptPath: 'res://main.gd' });
    assert.ok(!initial.includes('load_steps'), 'Godot 4.8 scenes should omit deprecated load_steps');
    fs.writeFileSync(sceneFile, initial, 'utf8');

    addNodeToTscn(sceneFile, {
      name: 'Player',
      type: 'CharacterBody2D',
      parent: '.',
      properties: { position: 'Vector2(10, 20)' },
      groups: ['player'],
    });

    setNodePropertyInTscn(sceneFile, {
      name: 'Player',
      parent: '.',
      property: 'position',
      value: 'Vector2(120, 240)',
    });

    const parsed = parseTscn(fs.readFileSync(sceneFile, 'utf8'));
    assert.equal(parsed.nodes.length, 2);
    assert.equal(parsed.nodes[1].name, 'Player');
    assert.equal(parsed.nodes[1].properties.position, 'Vector2(120, 240)');

    assert.equal(removeNodeFromTscn(sceneFile, { name: 'Player', parent: '.' }), true);
    const after = parseTscn(fs.readFileSync(sceneFile, 'utf8'));
    assert.equal(after.nodes.length, 1);

    const tres = buildTres({ type: 'Resource', scriptPath: 'res://data/item.gd', properties: { damage: '15' } });
    assert.ok(tres.includes('[gd_resource type="Resource" format=3]'));
    assert.ok(tres.includes('damage = 15'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
