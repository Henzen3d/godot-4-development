import { callEditorBridge } from '../utils/bridge-client.mjs';

export const editorTools = [
  {
    name: 'editor_get_state',
    domain: 'editor',
    description: 'Get live state of the open Godot 4.8 Editor (version, open scene path, selected nodes, play state).',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      return callEditorBridge('editor_get_state');
    },
  },
  {
    name: 'editor_get_scene_tree',
    domain: 'editor',
    description: 'Inspect the live node tree of the scene currently open in the Godot Editor.',
    inputSchema: {
      type: 'object',
      properties: {
        maxDepth: { type: 'integer', default: 10 },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_get_scene_tree', params);
    },
  },
  {
    name: 'editor_open_scene',
    domain: 'editor',
    description: 'Open a scene (res://...) in the Godot Editor.',
    inputSchema: {
      type: 'object',
      required: ['scenePath'],
      properties: { scenePath: { type: 'string' } },
    },
    async handler(params) {
      return callEditorBridge('editor_open_scene', params);
    },
  },
  {
    name: 'editor_save_scene',
    domain: 'editor',
    description: 'Save the scene currently open in the Godot Editor.',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      return callEditorBridge('editor_save_scene');
    },
  },
  {
    name: 'editor_add_node',
    domain: 'editor',
    description: 'Add a node to the open scene in the Godot Editor as an undoable Undo/Redo action.',
    inputSchema: {
      type: 'object',
      required: ['type', 'name'],
      properties: {
        parentPath: { type: 'string', default: '.', description: 'Path relative to edited scene root ("." for root).' },
        type: { type: 'string', description: 'Godot node class name, e.g. CharacterBody2D, Sprite2D, Label.' },
        name: { type: 'string' },
        properties: { type: 'object', default: {} },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_add_node', params);
    },
  },
  {
    name: 'editor_remove_node',
    domain: 'editor',
    description: 'Remove a node from the open scene in the Godot Editor as an undoable action.',
    inputSchema: {
      type: 'object',
      required: ['nodePath'],
      properties: { nodePath: { type: 'string' } },
    },
    async handler(params) {
      return callEditorBridge('editor_remove_node', params);
    },
  },
  {
    name: 'editor_set_property',
    domain: 'editor',
    description: 'Set a property on a node in the open Godot Editor scene as an undoable action. Supports JSON primitives and typed objects (Vector2, Vector3, Color).',
    inputSchema: {
      type: 'object',
      required: ['nodePath', 'property', 'value'],
      properties: {
        nodePath: { type: 'string' },
        property: { type: 'string' },
        value: {},
      },
    },
    async handler(params) {
      return callEditorBridge('editor_set_property', params);
    },
  },
  {
    name: 'editor_attach_script',
    domain: 'editor',
    description: 'Attach a GDScript (res://...) to a node in the open scene as an undoable action.',
    inputSchema: {
      type: 'object',
      required: ['nodePath', 'scriptPath'],
      properties: {
        nodePath: { type: 'string' },
        scriptPath: { type: 'string' },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_attach_script', params);
    },
  },
  {
    name: 'editor_select_nodes',
    domain: 'editor',
    description: 'Select one or more nodes in the Godot Editor SceneTree dock.',
    inputSchema: {
      type: 'object',
      required: ['nodePaths'],
      properties: {
        nodePaths: { type: 'array', items: { type: 'string' } },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_select_nodes', params);
    },
  },
  {
    name: 'editor_play',
    domain: 'editor',
    description: 'Run the main project, current scene, or stop playing inside the Godot Editor.',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['play_main', 'play_current', 'stop'] },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_play', params);
    },
  },
  {
    name: 'editor_screenshot_viewport',
    domain: 'editor',
    description: 'Capture a screenshot of the current Godot Editor viewport and save it as a PNG.',
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', default: 'user://mcp_editor_viewport.png' },
      },
    },
    async handler(params) {
      return callEditorBridge('editor_screenshot_viewport', params);
    },
  },
  {
    name: 'editor_filesystem_scan',
    domain: 'editor',
    description: 'Trigger a resource filesystem rescan inside the open Godot Editor.',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      return callEditorBridge('editor_filesystem_scan');
    },
  },
  {
    name: 'editor_eval',
    domain: 'editor',
    description: 'Evaluate a GDScript expression in the open Godot Editor context.',
    inputSchema: {
      type: 'object',
      required: ['expression'],
      properties: { expression: { type: 'string' } },
    },
    async handler(params) {
      return callEditorBridge('editor_eval', params);
    },
  },
];
