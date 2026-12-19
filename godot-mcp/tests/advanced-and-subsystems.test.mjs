import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { invokeTool, listTools } from '../src/tools/index.mjs';

function makeTempProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'godot-mcp-adv-'));
  fs.writeFileSync(
    path.join(dir, 'project.godot'),
    [
      'config_version=5',
      '',
      '[application]',
      'config/name="AdvDemo"',
      'run/main_scene="res://scenes/main.tscn"',
      '',
    ].join('\n'),
    'utf8'
  );
  return dir;
}

test('all 65 tools are registered in full mode', () => {
  const tools = listTools('full');
  assert.equal(tools.length, 65);
  const names = new Set(tools.map((t) => t.name));
  for (const required of [
    'project_rename_file',
    'gdscript_rename_symbol',
    'gdscript_lsp',
    'lookup_godot_api',
    'capture_movie',
    'project_import_assets',
    'physics_set_layer_names',
    'audio_create_bus_layout',
    'shader_create',
    'ui_create_theme',
    'animation_inspect',
    'signal_connect_in_scene',
    'autoload_manage',
    'gdscript_scaffold',
    'project_create_folder_layout',
  ]) {
    assert.ok(names.has(required), `Missing tool: ${required}`);
  }
});

test('project_rename_file preserves .uid sidecar and updates references', async () => {
  const dir = makeTempProject();
  try {
    await invokeTool('project_create_folder_layout', { projectPath: dir, folders: ['scripts', 'scenes'] });
    const oldGd = path.join(dir, 'scripts', 'hero.gd');
    fs.writeFileSync(oldGd, 'class_name Hero\nextends Node2D\n', 'utf8');
    fs.writeFileSync(`${oldGd}.uid`, 'uid://abc123\n', 'utf8');
    fs.writeFileSync(
      path.join(dir, 'scenes', 'main.tscn'),
      '[gd_scene format=3]\n\n[ext_resource type="Script" path="res://scripts/hero.gd" id="1"]\n',
      'utf8'
    );

    const preview = await invokeTool('project_rename_file', {
      projectPath: dir,
      oldPath: 'res://scripts/hero.gd',
      newPath: 'res://scripts/player.gd',
      preview: true,
    });
    assert.equal(preview.preview, true);
    assert.equal(preview.uidSidecarMoved, true);
    assert.equal(fs.existsSync(oldGd), true);

    const applied = await invokeTool('project_rename_file', {
      projectPath: dir,
      oldPath: 'res://scripts/hero.gd',
      newPath: 'res://scripts/player.gd',
      preview: false,
    });
    assert.equal(applied.renamed, true);
    assert.equal(fs.existsSync(path.join(dir, 'scripts', 'player.gd')), true);
    assert.equal(fs.existsSync(path.join(dir, 'scripts', 'player.gd.uid')), true);
    const sceneText = fs.readFileSync(path.join(dir, 'scenes', 'main.tscn'), 'utf8');
    assert.ok(sceneText.includes('res://scripts/player.gd'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('subsystem tools scaffold shaders, audio buses, Godot 4.8 UI theme sounds, physics layers, signals, and typed GDScript', async () => {
  const dir = makeTempProject();
  try {
    await invokeTool('physics_set_layer_names', {
      projectPath: dir,
      dimension: '2d',
      layers: { 1: 'world', 2: 'player', 3: 'enemies' },
    });
    const audioRes = await invokeTool('audio_create_bus_layout', { projectPath: dir });
    assert.equal(audioRes.busCount, 4);

    const buses = await invokeTool('audio_list_buses', { projectPath: dir });
    assert.equal(buses.buses.length, 4);

    const shader = await invokeTool('shader_create', {
      projectPath: dir,
      shaderPath: 'res://shaders/hit.gdshader',
      preset: 'damage_flash',
    });
    assert.equal(shader.preset, 'damage_flash');

    const theme = await invokeTool('ui_create_theme', {
      projectPath: dir,
      themePath: 'res://ui/theme.tres',
      pressedSoundPath: 'res://audio/click.wav',
    });
    assert.equal(theme.created, true);
    assert.ok(fs.readFileSync(path.join(dir, 'ui', 'theme.tres'), 'utf8').includes('Button/sounds/pressed_sound'));

    const scaffold = await invokeTool('gdscript_scaffold', {
      projectPath: dir,
      scriptPath: 'res://scripts/player.gd',
      template: 'character_2d',
      className: 'PlayerController',
    });
    assert.equal(scaffold.created, true);
    const gdText = fs.readFileSync(path.join(dir, 'scripts', 'player.gd'), 'utf8');
    assert.ok(gdText.includes('get_gravity()'));
    assert.ok(!gdText.includes('yield'));

    await invokeTool('scene_create', {
      projectPath: dir,
      scenePath: 'res://scenes/ui.tscn',
      rootName: 'Menu',
      rootType: 'Control',
    });
    const sig = await invokeTool('signal_connect_in_scene', {
      projectPath: dir,
      scenePath: 'res://scenes/ui.tscn',
      signal: 'pressed',
      from: 'PlayBtn',
      to: '.',
      method: '_on_play_pressed',
    });
    assert.equal(sig.added, true);

    const renamePreview = await invokeTool('gdscript_rename_symbol', {
      projectPath: dir,
      oldName: 'PlayerController',
      newName: 'HeroController',
      preview: true,
    });
    assert.equal(renamePreview.totalReplacements, 1);

    await invokeTool('autoload_manage', {
      projectPath: dir,
      action: 'add',
      name: 'SignalBus',
      scriptPath: 'res://autoload/signal_bus.gd',
    });
    const autos = await invokeTool('autoload_manage', { projectPath: dir, action: 'list' });
    assert.equal(autos.autoloads.SignalBus, '*res://autoload/signal_bus.gd');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
