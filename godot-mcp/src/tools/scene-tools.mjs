import fs from 'node:fs';
import {
  assertGodotProject,
  resolveResPath,
  toResPath,
  writeFileAtomic,
} from '../utils/paths.mjs';
import {
  addNodeToTscn,
  buildTres,
  buildTscn,
  parseTscn,
  removeNodeFromTscn,
  setNodePropertyInTscn,
} from '../utils/tscn.mjs';

export const sceneTools = [
  {
    name: 'scene_inspect',
    domain: 'scene',
    description: 'Parse a .tscn scene file and return its external resources, sub-resources, node hierarchy, properties, and signal connections.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string', description: 'e.g. res://scenes/main.tscn' },
      },
    },
    async handler({ projectPath, scenePath }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      const raw = fs.readFileSync(abs, 'utf8');
      return { scene: toResPath(root, abs), ...parseTscn(raw) };
    },
  },
  {
    name: 'scene_create',
    domain: 'scene',
    description: 'Create a new Godot 4.8 .tscn scene (omits deprecated load_steps), optionally attaching a root script.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath', 'rootName'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
        rootName: { type: 'string' },
        rootType: { type: 'string', default: 'Node2D' },
        scriptPath: { type: 'string', description: 'Optional res:// path to a .gd script.' },
        overwrite: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, scenePath, rootName, rootType = 'Node2D', scriptPath = null, overwrite = false }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      if (fs.existsSync(abs) && !overwrite) {
        throw new Error(`Scene already exists: ${toResPath(root, abs)}. Pass overwrite=true to replace.`);
      }
      const content = buildTscn({ rootName, rootType, scriptPath });
      writeFileAtomic(abs, content);
      return { created: true, scene: toResPath(root, abs), rootName, rootType, scriptPath };
    },
  },
  {
    name: 'scene_add_node',
    domain: 'scene',
    description: 'Surgically append a node to an existing .tscn file preserving resource IDs, UIDs, and unrelated nodes.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath', 'name', 'type'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
        name: { type: 'string' },
        type: { type: 'string' },
        parent: { type: 'string', default: '.' },
        properties: { type: 'object', default: {} },
        groups: { type: 'array', items: { type: 'string' }, default: [] },
      },
    },
    async handler({ projectPath, scenePath, name, type, parent = '.', properties = {}, groups = [] }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      addNodeToTscn(abs, { name, type, parent, properties, groups });
      return { added: true, scene: toResPath(root, abs), name, type, parent };
    },
  },
  {
    name: 'scene_remove_node',
    domain: 'scene',
    description: 'Remove a node block from an existing .tscn file.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath', 'name'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
        name: { type: 'string' },
        parent: { type: 'string' },
      },
    },
    async handler({ projectPath, scenePath, name, parent }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      const removed = removeNodeFromTscn(abs, { name, parent });
      return { removed, scene: toResPath(root, abs), name };
    },
  },
  {
    name: 'scene_set_node_property',
    domain: 'scene',
    description: 'Set or update a serialized property on a node inside a .tscn file.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'scenePath', 'name', 'property', 'value'],
      properties: {
        projectPath: { type: 'string' },
        scenePath: { type: 'string' },
        name: { type: 'string' },
        parent: { type: 'string' },
        property: { type: 'string' },
        value: { type: 'string', description: 'Godot serialized value, e.g. Vector2(100, 200), true, 42.' },
      },
    },
    async handler({ projectPath, scenePath, name, parent, property, value }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, scenePath);
      setNodePropertyInTscn(abs, { name, parent, property, value });
      return { updated: true, scene: toResPath(root, abs), name, property, value };
    },
  },
  {
    name: 'resource_create',
    domain: 'resource',
    description: 'Create a Godot 4.8 text resource (.tres), optionally attached to a custom Resource script.',
    inputSchema: {
      type: 'object',
      required: ['projectPath', 'resourcePath', 'type'],
      properties: {
        projectPath: { type: 'string' },
        resourcePath: { type: 'string' },
        type: { type: 'string', default: 'Resource' },
        scriptPath: { type: 'string' },
        properties: { type: 'object', default: {} },
        overwrite: { type: 'boolean', default: false },
      },
    },
    async handler({ projectPath, resourcePath, type = 'Resource', scriptPath = null, properties = {}, overwrite = false }) {
      const { root } = assertGodotProject(projectPath);
      const abs = resolveResPath(root, resourcePath);
      if (fs.existsSync(abs) && !overwrite) {
        throw new Error(`Resource already exists: ${toResPath(root, abs)}. Pass overwrite=true to replace.`);
      }
      const content = buildTres({ type, scriptPath, properties });
      writeFileAtomic(abs, content);
      return { created: true, resource: toResPath(root, abs), type };
    },
  },
];
