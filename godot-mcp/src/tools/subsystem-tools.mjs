import fs from 'node:fs';
import path from 'node:path';
import {
  assertGodotProject,
  resolveResPath,
  toResPath,
  writeFileAtomic,
} from '../utils/paths.mjs';
import {
  readProjectMetadata,
  removeProjectGodotSetting,
  setProjectGodotSetting,
} from '../utils/project-godot.mjs';
import { parseTscn } from '../utils/tscn.mjs';

const SHADER_PRESETS = {
  damage_flash: `shader_type canvas_item;

uniform vec4 flash_color : source_color = vec4(1.0, 1.0, 1.0, 1.0);
uniform float flash_amount : hint_range(0.0, 1.0) = 0.0;

void fragment() {
\tvec4 tex = texture(TEXTURE, UV);
\tCOLOR = vec4(mix(tex.rgb, flash_color.rgb, flash_amount), tex.a);
}
`,
  outline_2d: `shader_type canvas_item;

uniform vec4 outline_color : source_color = vec4(0.0, 0.0, 0.0, 1.0);
uniform float outline_width : hint_range(0.0, 8.0) = 1.0;

void fragment() {
\tvec4 base = texture(TEXTURE, UV);
\tvec2 size = TEXTURE_PIXEL_SIZE * outline_width;
\tfloat alpha = texture(TEXTURE, UV + vec2(size.x, 0.0)).a;
\talpha += texture(TEXTURE, UV + vec2(-size.x, 0.0)).a;
\talpha += texture(TEXTURE, UV + vec2(0.0, size.y)).a;
\talpha += texture(TEXTURE, UV + vec2(0.0, -size.y)).a;
\tCOLOR = base.a > 0.0 ? base : vec4(outline_color.rgb, clamp(alpha, 0.0, 1.0) * outline_color.a);
}
`,
  dissolve: `shader_type canvas_item;

uniform sampler2D noise_tex;
uniform float progress : hint_range(0.0, 1.0) = 0.0;
uniform vec4 edge_color : source_color = vec4(1.0, 0.5, 0.1, 1.0);
uniform float edge_width : hint_range(0.0, 0.2) = 0.06;

void fragment() {
\tvec4 tex = texture(TEXTURE, UV);
\tfloat n = texture(noise_tex, UV).r;
\tif (n < progress) {
\t\tdiscard;
\t}
\tfloat edge = smoothstep(progress, progress + edge_width, n);
\tCOLOR = vec4(mix(edge_color.rgb, tex.rgb, edge), tex.a);
}
`,
  fresnel_3d: `shader_type spatial;

uniform vec3 base_color : source_color = vec3(0.2, 0.4, 0.9);
uniform vec3 rim_color : source_color = vec3(0.5, 0.9, 1.0);
uniform float rim_power : hint_range(0.5, 8.0) = 3.0;

void fragment() {
\tfloat fresnel = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), rim_power);
\tALBEDO = base_color;
\tEMISSION = rim_color * fresnel;
}
`,
  blank_canvas: `shader_type canvas_item;

void fragment() {
\tCOLOR = texture(TEXTURE, UV);
}
`,
  blank_spatial: `shader_type spatial;

void fragment() {
\tALBEDO = vec3(1.0);
}
`,
  blank_particles: `shader_type particles;

void start() {
\tTRANSFORM = EMISSION_TRANSFORM;
}

void process() {
}
`,
};

const GDSCRIPT_TEMPLATES = {
  character_2d: (cls) => `class_name ${cls}
extends CharacterBody2D

@export var move_speed: float = 240.0
@export var jump_velocity: float = -420.0


func _physics_process(delta: float) -> void:
\tif not is_on_floor():
\t\tvelocity += get_gravity() * delta

\tif Input.is_action_just_pressed("jump") and is_on_floor():
\t\tvelocity.y = jump_velocity

\tvar direction: float = Input.get_axis("move_left", "move_right")
\tif direction != 0.0:
\t\tvelocity.x = direction * move_speed
\telse:
\t\tvelocity.x = move_toward(velocity.x, 0.0, move_speed)

\tmove_and_slide()
`,
  character_3d: (cls) => `class_name ${cls}
extends CharacterBody3D

@export var move_speed: float = 6.0
@export var jump_velocity: float = 5.0


func _physics_process(delta: float) -> void:
\tif not is_on_floor():
\t\tvelocity += get_gravity() * delta

\tif Input.is_action_just_pressed("jump") and is_on_floor():
\t\tvelocity.y = jump_velocity

\tvar input_dir: Vector2 = Input.get_vector("move_left", "move_right", "move_up", "move_down")
\tvar direction: Vector3 = (transform.basis * Vector3(input_dir.x, 0.0, input_dir.y)).normalized()
\tif direction != Vector3.ZERO:
\t\tvelocity.x = direction.x * move_speed
\t\tvelocity.z = direction.z * move_speed
\telse:
\t\tvelocity.x = move_toward(velocity.x, 0.0, move_speed)
\t\tvelocity.z = move_toward(velocity.z, 0.0, move_speed)

\tmove_and_slide()
`,
  resource: (cls) => `class_name ${cls}
extends Resource

@export var id: StringName = &""
@export var display_name: String = ""
@export_multiline var description: String = ""
`,
  signal_bus: () => `extends Node

## Global event bus autoload. Prefer local node signals when possible.

signal game_started()
signal game_paused(paused: bool)
signal score_changed(new_score: int)
`,
  state_machine: (cls) => `class_name ${cls}
extends Node

@export var initial_state: Node

var current_state: Node = null
var _states: Dictionary[StringName, Node] = {}


func _ready() -> void:
\tfor child: Node in get_children():
\t\t_states[child.name] = child
\tif initial_state != null:
\t\ttransition_to(initial_state.name)


func _process(delta: float) -> void:
\tif current_state != null and current_state.has_method(&"update"):
\t\tcurrent_state.call(&"update", delta)


func _physics_process(delta: float) -> void:
\tif current_state != null and current_state.has_method(&"physics_update"):
\t\tcurrent_state.call(&"physics_update", delta)


func transition_to(state_name: StringName) -> void:
\tif not _states.has(state_name):
\t\tpush_warning("State not found: %s" % state_name)
\t\treturn
\tif current_state != null and current_state.has_method(&"exit"):
\t\tcurrent_state.call(&"exit")
\tcurrent_state = _states[state_name]
\tif current_state.has_method(&"enter"):
\t\tcurrent_state.call(&"enter")
`,
  ui_panel: (cls) => `class_name ${cls}
extends Control

signal closed()


func open() -> void:
\tvisible = true


func close() -> void:
\tvisible = false
\tclosed.emit()
`,
  headless_test: () => `extends SceneTree


func _init() -> void:
\tvar passed: int = 0
\tvar failed: int = 0

\t# Example assertion
\tif 2 + 2 == 4:
\t\tpassed += 1
\telse:
\t\tfailed += 1
\t\tpush_error("Math assertion failed")

\tprint("Tests complete — passed: %d, failed: %d" % [passed, failed])
\tquit(0 if failed == 0 else 1)
`,
};

export const subsystemTools = [
  {
    name: 'autoload_manage',
    domain: 'project',
    description: 'List, add, or remove Autoload singletons in project.godot (handles the "*" prefix automatically).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'action'],
      properties: {
        projectPath: { type: 'string' },
        action: { type: 'string', enum: ['list', 'add', 'remove'] },
        name: { type: 'string', description: 'Autoload singleton name (for add/remove).' },
        scriptPath: { type: 'string', description: 'res:// script or scene path (for add).' },
      },
    },
    async handler({ projectPath, action, name = '', scriptPath = '' }) {
      const { projectFile } = assertGodotProject(projectPath);
      if (action === 'list') {
        const meta = readProjectMetadata(projectFile);
        return { autoloads: meta.autoloads };
      }
      if (!name) throw new Error('name is required for add/remove.');
      if (action === 'add') {
        if (!scriptPath) throw new Error('scriptPath is required for add.');
        const normalized = scriptPath.startsWith('*') ? scriptPath : `*${scriptPath}`;
        setProjectGodotSetting(projectFile, 'autoload', name, `"${normalized}"`);
        return { added: true, name, path: normalized };
      }
      const removed = removeProjectGodotSetting(projectFile, 'autoload', name);
      return { removed, name };
    },
  },
  {
    name: 'physics_set_layer_names',
    domain: 'physics',
    description: 'Configure human-readable 2D or 3D physics layer names in project.godot (layer_names/2d_physics/* or 3d_physics/*).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'dimension', 'layers'],
      properties: {
        projectPath: { type: 'string' },
        dimension: { type: 'string', enum: ['2d', '3d'] },
        layers: {
          type: 'object',
          description: 'Map of layer number (1-32) to name, e.g. {"1": "world", "2": "player", "3": "enemies"}.',
        },
      },
    },
    async handler({ projectPath, dimension, layers }) {
      const { projectFile } = assertGodotProject(projectPath);
      const prefix = dimension === '3d' ? '3d_physics' : '2d_physics';
      const updated = {};
      for (const [layerNum, label] of Object.entries(layers)) {
        const n = Number.parseInt(layerNum, 10);
        if (!Number.isInteger(n) || n < 1 || n > 32) {
          throw new Error(`Invalid physics layer index "${layerNum}". Must be 1..32.`);
        }
        setProjectGodotSetting(projectFile, 'layer_names', `${prefix}/layer_${n}`, `"${String(label)}"`);
        updated[n] = String(label);
      }
      return { dimension, updated };
    },
  },
  {
    name: 'audio_create_bus_layout',
    domain: 'audio',
    description: 'Create or replace a Godot 4.8 AudioBusLayout resource (default_bus_layout.tres) with named buses, dB volume, and send routing.',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        outputPath: { type: 'string', default: 'res://default_bus_layout.tres' },
        buses: {
          type: 'array',
          default: [
            { name: 'Master', volumeDb: 0.0 },
            { name: 'Music', volumeDb: -6.0, send: 'Master' },
            { name: 'SFX', volumeDb: -2.0, send: 'Master' },
            { name: 'UI', volumeDb: -4.0, send: 'Master' },
          ],
          items: { type: 'object' },
        },
      },
    },
    async handler({
      projectPath,
      outputPath = 'res://default_bus_layout.tres',
      buses = [
        { name: 'Master', volumeDb: 0.0 },
        { name: 'Music', volumeDb: -6.0, send: 'Master' },
        { name: 'SFX', volumeDb: -2.0, send: 'Master' },
        { name: 'UI', volumeDb: -4.0, send: 'Master' },
      ],
    }) {
      const { root, projectFile } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, outputPath);
      const lines = ['[gd_resource type="AudioBusLayout" format=3]', '', '[resource]'];

      buses.forEach((bus, idx) => {
        lines.push(`bus/${idx}/name = &"${bus.name}"`);
        lines.push(`bus/${idx}/solo = ${Boolean(bus.solo)}`);
        lines.push(`bus/${idx}/mute = ${Boolean(bus.mute)}`);
        lines.push(`bus/${idx}/bypass_fx = false`);
        lines.push(`bus/${idx}/volume_db = ${Number(bus.volumeDb ?? 0.0).toFixed(2)}`);
        if (idx > 0) {
          lines.push(`bus/${idx}/send = &"${bus.send || 'Master'}"`);
        }
      });
      lines.push('');

      writeFileAtomic(abs, lines.join('\n'));
      const resPath = toResPath(root, abs);
      setProjectGodotSetting(projectFile, 'audio', 'buses/default_bus_layout', `"${resPath}"`);
      return { created: true, file: resPath, busCount: buses.length };
    },
  },
  {
    name: 'audio_list_buses',
    domain: 'audio',
    description: 'Read configured audio buses from default_bus_layout.tres (or specified path).',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        layoutPath: { type: 'string', default: 'res://default_bus_layout.tres' },
      },
    },
    async handler({ projectPath, layoutPath = 'res://default_bus_layout.tres' }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, layoutPath);
      if (!fs.existsSync(abs)) {
        return { exists: false, file: toResPath(root, abs), buses: [] };
      }
      const raw = fs.readFileSync(abs, 'utf8');
      const busMap = new Map();
      for (const line of raw.split(/\r?\n/)) {
        const m = line.match(/^bus\/(\d+)\/(\w+)\s*=\s*(.+)$/);
        if (!m) continue;
        const idx = Number(m[1]);
        if (!busMap.has(idx)) busMap.set(idx, { index: idx });
        busMap.get(idx)[m[2]] = m[3].trim();
      }
      return {
        exists: true,
        file: toResPath(root, abs),
        buses: Array.from(busMap.values()).sort((a, b) => a.index - b.index),
      };
    },
  },
  {
    name: 'shader_create',
    domain: 'shader',
    description: 'Create a Godot 4.8 .gdshader file from a production preset (damage_flash, outline_2d, dissolve, fresnel_3d, blank_canvas, blank_spatial, blank_particles) or custom code.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'shaderPath'],
      properties: {
        projectPath: { type: 'string' },
        shaderPath: { type: 'string', description: 'e.g. res://shaders/damage_flash.gdshader' },
        preset: {
          type: 'string',
          enum: Object.keys(SHADER_PRESETS),
          default: 'blank_canvas',
        },
        customCode: { type: 'string', description: 'Optional raw shader code overriding preset.' },
      },
    },
    async handler({ projectPath, shaderPath, preset = 'blank_canvas', customCode = '' }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, shaderPath);
      const code = customCode || SHADER_PRESETS[preset] || SHADER_PRESETS.blank_canvas;
      writeFileAtomic(abs, code);
      return { created: true, shader: toResPath(root, abs), preset: customCode ? 'custom' : preset };
    },
  },
  {
    name: 'ui_create_theme',
    domain: 'ui',
    description: 'Create a Godot 4.8 Theme (.tres) with StyleBoxFlat button styling and optional Godot 4.8 UI theme sound slots (pressed_sound, hover_sound, focus_sound).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'themePath'],
      properties: {
        projectPath: { type: 'string' },
        themePath: { type: 'string', default: 'res://ui/main_theme.tres' },
        bgColor: { type: 'string', default: 'Color(0.14, 0.16, 0.22, 1.0)' },
        hoverColor: { type: 'string', default: 'Color(0.22, 0.27, 0.38, 1.0)' },
        accentColor: { type: 'string', default: 'Color(0.32, 0.62, 0.96, 1.0)' },
        cornerRadius: { type: 'integer', default: 8 },
        pressedSoundPath: { type: 'string', description: 'Optional res:// audio stream for Godot 4.8 Button pressed_sound.' },
        hoverSoundPath: { type: 'string', description: 'Optional res:// audio stream for Godot 4.8 Button hover_sound.' },
      },
    },
    async handler({
      projectPath,
      themePath = 'res://ui/main_theme.tres',
      bgColor = 'Color(0.14, 0.16, 0.22, 1.0)',
      hoverColor = 'Color(0.22, 0.27, 0.38, 1.0)',
      accentColor = 'Color(0.32, 0.62, 0.96, 1.0)',
      cornerRadius = 8,
      pressedSoundPath = '',
      hoverSoundPath = '',
    }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, themePath);

      const ext = [];
      const soundLines = [];
      if (pressedSoundPath) {
        ext.push(`[ext_resource type="AudioStream" path="${pressedSoundPath}" id="1_pressed"]`);
        soundLines.push('Button/sounds/pressed_sound = ExtResource("1_pressed")');
      }
      if (hoverSoundPath) {
        ext.push(`[ext_resource type="AudioStream" path="${hoverSoundPath}" id="2_hover"]`);
        soundLines.push('Button/sounds/hover_sound = ExtResource("2_hover")');
      }

      const content = [
        '[gd_resource type="Theme" format=3]',
        ...(ext.length > 0 ? ['', ...ext] : []),
        '',
        '[sub_resource type="StyleBoxFlat" id="StyleBoxFlat_normal"]',
        `bg_color = ${bgColor}`,
        `corner_radius_top_left = ${cornerRadius}`,
        `corner_radius_top_right = ${cornerRadius}`,
        `corner_radius_bottom_right = ${cornerRadius}`,
        `corner_radius_bottom_left = ${cornerRadius}`,
        'content_margin_left = 14.0',
        'content_margin_right = 14.0',
        'content_margin_top = 8.0',
        'content_margin_bottom = 8.0',
        '',
        '[sub_resource type="StyleBoxFlat" id="StyleBoxFlat_hover"]',
        `bg_color = ${hoverColor}`,
        `border_color = ${accentColor}`,
        'border_width_left = 1',
        'border_width_top = 1',
        'border_width_right = 1',
        'border_width_bottom = 1',
        `corner_radius_top_left = ${cornerRadius}`,
        `corner_radius_top_right = ${cornerRadius}`,
        `corner_radius_bottom_right = ${cornerRadius}`,
        `corner_radius_bottom_left = ${cornerRadius}`,
        'content_margin_left = 14.0',
        'content_margin_right = 14.0',
        'content_margin_top = 8.0',
        'content_margin_bottom = 8.0',
        '',
        '[resource]',
        'Button/styles/normal = SubResource("StyleBoxFlat_normal")',
        'Button/styles/hover = SubResource("StyleBoxFlat_hover")',
        'Button/styles/focus = SubResource("StyleBoxFlat_hover")',
        ...soundLines,
        '',
      ].join('\n');

      writeFileAtomic(abs, content);
      return { created: true, theme: toResPath(root, abs) };
    },
  },
  {
    name: 'animation_inspect',
    domain: 'animation',
    description: 'Inspect AnimationPlayer nodes, Animation sub-resources, and lengths inside a .tscn scene file.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
      },
    },
    async handler({ projectPath, scenePath }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      const parsed = parseTscn(fs.readFileSync(abs, 'utf8'));
      const animNodes = parsed.nodes.filter((n) => n.type === 'AnimationPlayer' || n.type === 'AnimationTree');
      const animations = parsed.subResources
        .filter((r) => r.type === 'Animation')
        .map((r) => ({
          id: r.id,
          name: r.properties.resource_name || r.id,
          length: r.properties.length || '1.0',
          loopMode: r.properties.loop_mode || '0',
        }));
      return { scene: toResPath(root, abs), animNodes, animations };
    },
  },
  {
    name: 'signal_connect_in_scene',
    domain: 'scene',
    description: 'Safely append or remove a signal connection ([connection ...]) inside a .tscn scene file.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath', 'signal', 'from', 'to', 'method'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
        signal: { type: 'string' },
        from: { type: 'string', description: 'Source node path (e.g. Button or .).' },
        to: { type: 'string', description: 'Target node path (e.g. .).' },
        method: { type: 'string', description: 'Target method name (e.g. _on_button_pressed).' },
        remove: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, scenePath, signal, from, to, method, remove = false }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      const raw = fs.readFileSync(abs, 'utf8');
      const eol = raw.includes('\r\n') ? '\r\n' : '\n';
      const entry = `[connection signal="${signal}" from="${from}" to="${to}" method="${method}"]`;

      if (remove) {
        const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== entry);
        writeFileAtomic(abs, lines.join(eol));
        return { removed: true, scene: toResPath(root, abs), entry };
      }
      if (raw.includes(entry)) {
        return { added: false, alreadyExists: true, scene: toResPath(root, abs), entry };
      }
      const next = raw.replace(/\s*$/, '') + eol + entry + eol;
      writeFileAtomic(abs, next);
      return { added: true, scene: toResPath(root, abs), entry };
    },
  },
  {
    name: 'gdscript_scaffold',
    domain: 'script',
    description: 'Generate idiomatic, statically typed Godot 4.8 GDScript 2.0 files (character_2d, character_3d, resource, signal_bus, state_machine, ui_panel, headless_test).',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scriptPath', 'template'],
      properties: {
        projectPath: { type: 'string' },
        scriptPath: { type: 'string' },
        template: {
          type: 'string',
          enum: Object.keys(GDSCRIPT_TEMPLATES),
        },
        className: { type: 'string', default: 'NewScript' },
        overwrite: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, scriptPath, template, className = 'NewScript', overwrite = false }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scriptPath);
      if (fs.existsSync(abs) && !overwrite) {
        throw new Error(`Script already exists: ${toResPath(root, abs)}. Pass overwrite=true to replace.`);
      }
      const builder = GDSCRIPT_TEMPLATES[template];
      if (!builder) throw new Error(`Unknown template: ${template}`);
      writeFileAtomic(abs, builder(className));
      return { created: true, script: toResPath(root, abs), template, className };
    },
  },
  {
    name: 'project_create_folder_layout',
    domain: 'project',
    description: 'Scaffold a clean production Godot 4.8 folder structure (scenes, scripts, resources, assets, audio, shaders, ui, autoload, tests).',
    inputSchema: {
      type: 'object',
      required: ['projectPath'],
      properties: {
        projectPath: { type: 'string' },
        folders: {
          type: 'array',
          items: { type: 'string' },
          default: ['scenes', 'scripts', 'resources', 'assets', 'audio', 'shaders', 'ui', 'autoload', 'tests'],
        },
      },
    },
    async handler({
      projectPath,
      folders = ['scenes', 'scripts', 'resources', 'assets', 'audio', 'shaders', 'ui', 'autoload', 'tests'],
    }) {
      const { root } = assertGodotProject(projectPath);
      const created = [];
      for (const folder of folders) {
        const abs = resolveResPath(root, folder);
        if (!fs.existsSync(abs)) {
          fs.mkdirSync(abs, { recursive: true });
          created.push(toResPath(root, abs));
        }
      }
      return { createdCount: created.length, created };
    },
  },
];
