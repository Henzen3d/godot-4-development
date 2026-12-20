import fs from 'node:fs';
import { writeFileAtomic } from './paths.mjs';

/**
 * Parses a Godot 4.x text scene (.tscn) into structured header, resources, nodes, and connections.
 */
export function parseTscn(text) {
  const lines = text.split(/\r?\n/);
  const result = {
    header: null,
    extResources: [],
    subResources: [],
    nodes: [],
    connections: [],
  };

  let current = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith(';')) continue;

    if (line.startsWith('[') && line.endsWith(']')) {
      const inner = line.slice(1, -1).trim();
      const spaceIdx = inner.indexOf(' ');
      const tag = spaceIdx === -1 ? inner : inner.slice(0, spaceIdx);
      const attrs = spaceIdx === -1 ? {} : parseAttrs(inner.slice(spaceIdx + 1));

      if (tag === 'gd_scene' || tag === 'gd_resource') {
        result.header = { tag, attrs };
        current = null;
      } else if (tag === 'ext_resource') {
        const entry = { ...attrs };
        result.extResources.push(entry);
        current = null;
      } else if (tag === 'sub_resource') {
        const entry = { ...attrs, properties: {} };
        result.subResources.push(entry);
        current = entry;
      } else if (tag === 'node') {
        const entry = {
          name: attrs.name || '',
          type: attrs.type || null,
          parent: attrs.parent ?? null,
          instance: attrs.instance || null,
          uniqueNameInOwner: false,
          groups: attrs.groups || null,
          properties: {},
        };
        result.nodes.push(entry);
        current = entry;
      } else if (tag === 'connection') {
        result.connections.push({ ...attrs });
        current = null;
      } else {
        current = null;
      }
      continue;
    }

    if (current) {
      const eqIdx = raw.indexOf('=');
      if (eqIdx !== -1) {
        const key = raw.slice(0, eqIdx).trim();
        const val = raw.slice(eqIdx + 1).trim();
        current.properties[key] = val;
        if (key === 'unique_name_in_owner' && val === 'true') {
          current.uniqueNameInOwner = true;
        }
      }
    }
  }

  return result;
}

function parseAttrs(attrStr) {
  const attrs = {};
  const regex = /(\w+)\s*=\s*("[^"]*"|ExtResource\([^)]*\)|SubResource\([^)]*\)|\[[^\]]*\]|\S+)/g;
  let match;
  while ((match = regex.exec(attrStr)) !== null) {
    let val = match[2];
    if (val.startsWith('"') && val.endsWith('"')) {
      val = val.slice(1, -1);
    }
    attrs[match[1]] = val;
  }
  return attrs;
}

/**
 * Creates a clean Godot 4.8 .tscn text scene (omitting deprecated `load_steps`).
 */
export function buildTscn({ rootName, rootType = 'Node2D', scriptPath = null, scriptUid = null } = {}) {
  const extResources = [];
  let scriptProp = '';

  if (scriptPath) {
    const uidAttr = scriptUid ? ` uid="${scriptUid}"` : '';
    extResources.push(`[ext_resource type="Script"${uidAttr} path="${scriptPath}" id="1_script"]`);
    scriptProp = '\nscript = ExtResource("1_script")';
  }

  const parts = ['[gd_scene format=3]'];
  if (extResources.length > 0) {
    parts.push('', ...extResources);
  }
  parts.push('', `[node name="${rootName}" type="${rootType}"]${scriptProp}`, '');
  return parts.join('\n');
}

/**
 * Surgically adds a node to an existing .tscn file without altering unrelated nodes/resources.
 */
export function addNodeToTscn(filePath, { name, type, parent = '.', properties = {}, groups = [] }) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  const groupsAttr = groups.length > 0 ? ` groups=[${groups.map((g) => `"${g}"`).join(', ')}]` : '';
  const nodeHeader = `[node name="${name}" type="${type}" parent="${parent}"${groupsAttr}]`;
  const propLines = Object.entries(properties).map(([k, v]) => `${k} = ${v}`);
  const block = [nodeHeader, ...propLines, ''];

  // Insert before the first [connection ...] section if present, else append
  const connIdx = lines.findIndex((l) => l.trim().startsWith('[connection '));
  if (connIdx !== -1) {
    lines.splice(connIdx, 0, ...block);
  } else {
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
      lines.pop();
    }
    lines.push('', ...block);
  }

  writeFileAtomic(filePath, lines.join(eol));
}

/**
 * Removes a node section (by name and optional parent) from a .tscn file.
 */
export function removeNodeFromTscn(filePath, { name, parent = undefined }) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  let start = -1;
  let end = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('[node ')) {
      if (start !== -1) {
        end = i;
        break;
      }
      const attrs = parseAttrs(trimmed.slice(6, -1));
      if (attrs.name === name && (parent === undefined || attrs.parent === parent)) {
        start = i;
      }
    } else if (start !== -1 && trimmed.startsWith('[')) {
      end = i;
      break;
    }
  }

  if (start === -1) return false;
  lines.splice(start, end - start);
  writeFileAtomic(filePath, lines.join(eol));
  return true;
}

/**
 * Sets or updates a property on a specific node inside a .tscn file.
 */
export function setNodePropertyInTscn(filePath, { name, parent = undefined, property, value }) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  let start = -1;
  let end = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('[node ')) {
      if (start !== -1) {
        end = i;
        break;
      }
      const attrs = parseAttrs(trimmed.slice(6, -1));
      if (attrs.name === name && (parent === undefined || (attrs.parent ?? null) === parent)) {
        start = i;
      }
    } else if (start !== -1 && trimmed.startsWith('[')) {
      end = i;
      break;
    }
  }

  if (start === -1) {
    throw new Error(`Node "${name}"${parent !== undefined ? ` (parent="${parent}")` : ''} not found in scene.`);
  }

  const propLine = `${property} = ${value}`;
  let updated = false;
  for (let i = start + 1; i < end; i++) {
    const eqIdx = lines[i].indexOf('=');
    if (eqIdx !== -1 && lines[i].slice(0, eqIdx).trim() === property) {
      lines[i] = propLine;
      updated = true;
      break;
    }
  }

  if (!updated) {
    let insertAt = end;
    while (insertAt > start + 1 && lines[insertAt - 1].trim() === '') {
      insertAt--;
    }
    lines.splice(insertAt, 0, propLine);
  }

  writeFileAtomic(filePath, lines.join(eol));
}

/**
 * Generates a simple Godot 4.8 .tres text resource.
 */
export function buildTres({ type, scriptPath = null, properties = {} }) {
  const parts = [`[gd_resource type="${type}" format=3]`];
  if (scriptPath) {
    parts.push('', `[ext_resource type="Script" path="${scriptPath}" id="1_script"]`);
  }
  parts.push('', '[resource]');
  if (scriptPath) {
    parts.push('script = ExtResource("1_script")');
  }
  for (const [k, v] of Object.entries(properties)) {
    parts.push(`${k} = ${v}`);
  }
  parts.push('');
  return parts.join('\n');
}
