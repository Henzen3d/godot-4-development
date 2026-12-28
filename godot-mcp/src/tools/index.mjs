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

function assertSchema(schema, value, field = 'arguments') {
  if (!schema) return;
  if (schema.type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error(`${field} must be an object.`);
    }
    for (const reqKey of schema.required || []) {
      if (value[reqKey] === undefined) {
        throw new Error(`${field}.${reqKey} is required.`);
      }
    }
    for (const [key, propSchema] of Object.entries(schema.properties || {})) {
      if (value[key] !== undefined) {
        assertSchema(propSchema, value[key], `${field}.${key}`);
      }
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
    if (schema.items) {
      value.forEach((item, i) => assertSchema(schema.items, item, `${field}[${i}]`));
    }
  } else if (schema.type === 'string' && typeof value !== 'string') {
    throw new Error(`${field} must be a string.`);
  } else if (schema.type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) {
    throw new Error(`${field} must be a finite number.`);
  } else if (schema.type === 'integer' && !Number.isInteger(value)) {
    throw new Error(`${field} must be an integer.`);
  } else if (schema.type === 'boolean' && typeof value !== 'boolean') {
    throw new Error(`${field} must be a boolean.`);
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    throw new Error(`${field} must be one of: ${schema.enum.join(', ')}.`);
  }
}

export async function invokeTool(name, args = {}, mode = 'full') {
  const safeArgs = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
  if (mode === 'compact') {
    const meta = compactTools.find((t) => t.name === name);
    if (!meta) {
      throw new Error(`Unknown compact-mode tool "${name}". Use godot_catalog or godot_call.`);
    }
    assertSchema(meta.inputSchema, safeArgs);
    if (name === 'godot_call') {
      const target = toolMap.get(safeArgs.op);
      if (target) assertSchema(target.inputSchema, safeArgs.params || {}, `${safeArgs.op}.params`);
    }
    return meta.handler(safeArgs);
  }

  const tool = toolMap.get(name);
  if (!tool) {
    throw new Error(`Unknown tool "${name}".`);
  }
  assertSchema(tool.inputSchema, safeArgs);
  return tool.handler(safeArgs);
}
