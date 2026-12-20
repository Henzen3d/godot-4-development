import { callRuntimeBridge } from '../utils/bridge-client.mjs';

export const runtimeTools = [
  {
    name: 'game_get_state',
    domain: 'runtime',
    description: 'Inspect running game state (current scene, FPS, node count, paused state, elapsed time).',
    inputSchema: { type: 'object', properties: {} },
    async handler() {
      return callRuntimeBridge('game_get_state');
    },
  },
  {
    name: 'game_get_scene_tree',
    domain: 'runtime',
    description: 'Inspect the live SceneTree of the running game (including dynamically spawned nodes).',
    inputSchema: {
      type: 'object',
      properties: {
        rootPath: { type: 'string', default: '/root' },
        maxDepth: { type: 'integer', default: 10 },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_get_scene_tree', params);
    },
  },
  {
    name: 'game_get_node',
    domain: 'runtime',
    description: 'Read properties (position, rotation, velocity, visibility, script vars) of a live node in the running game.',
    inputSchema: {
      type: 'object',
      required: ['nodePath'],
      properties: {
        nodePath: { type: 'string' },
        properties: { type: 'array', items: { type: 'string' }, default: [] },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_get_node', params);
    },
  },
  {
    name: 'game_set_node_property',
    domain: 'runtime',
    description: 'Set a property on a live node in the running game.',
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
      return callRuntimeBridge('game_set_node_property', params);
    },
  },
  {
    name: 'game_call_method',
    domain: 'runtime',
    description: 'Call a method on a live node in the running game.',
    inputSchema: {
      type: 'object',
      required: ['nodePath', 'method'],
      properties: {
        nodePath: { type: 'string' },
        method: { type: 'string' },
        args: { type: 'array', default: [] },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_call_method', params);
    },
  },
  {
    name: 'game_inject_input',
    domain: 'runtime',
    description: 'Inject an InputMap action (press/release/tap), key event, or mouse button click into the running game.',
    inputSchema: {
      type: 'object',
      required: ['kind'],
      properties: {
        kind: { type: 'string', enum: ['action_press', 'action_release', 'action_tap', 'key_press', 'key_release', 'mouse_click'] },
        action: { type: 'string', description: 'InputMap action name (for action_*).' },
        strength: { type: 'number', default: 1.0 },
        durationMs: { type: 'integer', default: 100, description: 'Hold time for action_tap.' },
        keycode: { type: 'integer', description: 'Godot keycode (for key_*).' },
        button: { type: 'integer', default: 1, description: 'Mouse button index (1=left, 2=right).' },
        x: { type: 'number', default: 0 },
        y: { type: 'number', default: 0 },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_inject_input', params);
    },
  },
  {
    name: 'game_screenshot',
    domain: 'runtime',
    description: 'Capture a screenshot of the running game viewport to a PNG file.',
    inputSchema: {
      type: 'object',
      properties: {
        outputPath: { type: 'string', default: 'user://mcp_game_screenshot.png' },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_screenshot', params);
    },
  },
  {
    name: 'game_eval',
    domain: 'runtime',
    description: 'Evaluate a GDScript expression against the live SceneTree of the running game.',
    inputSchema: {
      type: 'object',
      required: ['expression'],
      properties: {
        expression: { type: 'string' },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_eval', params);
    },
  },
  {
    name: 'game_get_logs',
    domain: 'runtime',
    description: 'Read buffered runtime logs/errors captured by McpRuntimeBridge with cursor paging.',
    inputSchema: {
      type: 'object',
      properties: {
        cursor: { type: 'integer', default: 0 },
        limit: { type: 'integer', default: 200 },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_get_logs', params);
    },
  },
  {
    name: 'game_control',
    domain: 'runtime',
    description: 'Pause/unpause the running game, change the active scene, or quit cleanly.',
    inputSchema: {
      type: 'object',
      required: ['command'],
      properties: {
        command: { type: 'string', enum: ['pause', 'unpause', 'change_scene', 'quit'] },
        scenePath: { type: 'string', description: 'Required when command="change_scene".' },
      },
    },
    async handler(params) {
      return callRuntimeBridge('game_control', params);
    },
  },
];
