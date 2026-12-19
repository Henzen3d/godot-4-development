import { projectTools } from './project-tools.mjs';
import { sceneTools } from './scene-tools.mjs';
import { scriptTools } from './script-tools.mjs';
import { bridgeTools } from './bridge-tools.mjs';
import { editorTools } from './editor-tools.mjs';
import { runtimeTools } from './runtime-tools.mjs';
import { advancedTools } from './advanced-tools.mjs';
import { subsystemTools } from './subsystem-tools.mjs';

export const allTools = [
  ...projectTools,
  ...sceneTools,
  ...scriptTools,
  ...bridgeTools,
  ...editorTools,
  ...runtimeTools,
  ...advancedTools,
  ...subsystemTools,
];

const toolMap = new Map(allTools.map((t) => [t.name, t]));

/**
 * Compact mode exposes only 2 tools (`godot_catalog` and `godot_call`)
 * to minimize LLM context overhead while keeping every operation accessible.
 */
const compactTools = [
  {
    name: 'godot_catalog',
    domain: 'meta',
    description: 'Discover available Godot 4.8 MCP operations and their parameter schemas. Filter by domain or search query.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keyword to filter tool names/descriptions.' },
        domain: { type: 'string', description: 'Filter by domain (project, scene, resource, script, diagnostics, testing, export, bridge, editor, runtime, physics, audio, shader, ui, animation).' },
        ops: { type: 'array', items: { type: 'string' }, description: 'Return full schemas for specific operation names.' },
      },
    },
    async handler({ query = '', domain = '', ops = [] }) {
      let list = allTools;
      if (Array.isArray(ops) && ops.length > 0) {
        const set = new Set(ops);
        return {
          operations: list
            .filter((t) => set.has(t.name))
            .map(({ name, domain: d, description, inputSchema }) => ({ name, domain: d, description, inputSchema })),
        };
      }
      if (domain) {
        const dLower = domain.toLowerCase();
        list = list.filter((t) => t.domain.toLowerCase() === dLower);
      }
      if (query) {
        const qLower = query.toLowerCase();
        list = list.filter(
          (t) => t.name.toLowerCase().includes(qLower) || t.description.toLowerCase().includes(qLower)
        );
      }
      return {
        total: list.length,
        operations: list.map(({ name, domain: d, description }) => ({ name, domain: d, description })),
      };
    },
  },
  {
    name: 'godot_call',
    domain: 'meta',
    description: 'Invoke any Godot 4.8 MCP operation discovered via godot_catalog.',
    inputSchema: {
      type: 'object',
      required: ['op'],
      properties: {
        op: { type: 'string', description: 'Operation name, e.g. godot_detect_info, scene_create, editor_add_node.' },
        params: { type: 'object', default: {} },
      },
    },
    async handler({ op, params = {} }) {
      const target = toolMap.get(op);
      if (!target) {
        throw new Error(`Unknown operation "${op}". Use godot_catalog to list valid operations.`);
      }
      return target.handler(params);
    },
  },
];

export function listTools(mode = 'full') {
  const active = mode === 'compact' ? compactTools : allTools;
  return active.map(({ name, description, inputSchema }) => ({
    name,
    description,
    inputSchema,
  }));
}

export async function invokeTool(name, args = {}, mode = 'full') {
  if (mode === 'compact') {
    const meta = compactTools.find((t) => t.name === name);
    if (!meta) {
      throw new Error(`Unknown compact-mode tool "${name}". Use godot_catalog or godot_call.`);
    }
    return meta.handler(args || {});
  }

  const tool = toolMap.get(name);
  if (!tool) {
    throw new Error(`Unknown tool "${name}".`);
  }
  return tool.handler(args || {});
}
