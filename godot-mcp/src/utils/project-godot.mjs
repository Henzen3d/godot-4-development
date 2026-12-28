import fs from 'node:fs';
import { writeFileAtomic } from './paths.mjs';

/**
 * Parses a Godot project.godot file into ordered sections and key/value pairs,
 * preserving multi-line values (such as InputMap dictionaries).
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function parseProjectGodot(text) {
  const lines = text.split(/\r?\n/);
  const sections = Object.create(null);
  let currentSection = '__root__';
  sections[currentSection] = Object.create(null);

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || trimmed.startsWith(';')) {
      i++;
      continue;
    }

    const secMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      currentSection = secMatch[1];
      if (DANGEROUS_KEYS.has(currentSection)) {
        throw new Error(`Invalid project.godot section name: "${currentSection}"`);
      }
      if (!Object.hasOwn(sections, currentSection)) sections[currentSection] = Object.create(null);
      i++;
      continue;
    }

    const eqIdx = raw.indexOf('=');
    if (eqIdx !== -1) {
      const key = raw.slice(0, eqIdx).trim();
      if (DANGEROUS_KEYS.has(key)) {
        throw new Error(`Invalid project.godot key name: "${key}"`);
      }
      let value = raw.slice(eqIdx + 1).trim();

      // Track brace/bracket/paren depth for multi-line values (InputMap, arrays, etc.)
      let depth = countDelimiterDelta(value);
      while (depth > 0 && i + 1 < lines.length) {
        i++;
        value += '\n' + lines[i];
        depth += countDelimiterDelta(lines[i]);
      }

      sections[currentSection][key] = value;
    }
    i++;
  }

  return sections;
}

function countDelimiterDelta(str) {
  let delta = 0;
  let inString = false;
  let escaped = false;
  for (const ch of str) {
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{' || ch === '[' || ch === '(') delta++;
      else if (ch === '}' || ch === ']' || ch === ')') delta--;
    }
  }
  return delta;
}

export function readProjectMetadata(projectFile) {
  const raw = fs.readFileSync(projectFile, 'utf8');
  const sections = parseProjectGodot(raw);
  const app = sections.application || {};
  const autoloads = sections.autoload || {};
  const inputs = sections.input || {};

  return {
    configVersion: sections.__root__?.config_version || null,
    name: stripQuotes(app['config/name'] || ''),
    mainScene: stripQuotes(app['run/main_scene'] || ''),
    features: app['config/features'] || null,
    icon: stripQuotes(app['config/icon'] || ''),
    autoloads: Object.fromEntries(
      Object.entries(autoloads).map(([k, v]) => [k, stripQuotes(v)])
    ),
    inputActions: Object.keys(inputs),
    sections,
  };
}

/**
 * Surgically sets a key inside a section of project.godot without disturbing
 * unrelated sections or comments.
 */
export function setProjectGodotSetting(projectFile, section, key, serializedValue) {
  if (/[\r\n]/.test(section) || /[\r\n]/.test(key)) {
    throw new Error('project.godot section and key must be single-line strings.');
  }
  const raw = fs.readFileSync(projectFile, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  let sectionStart = -1;
  let sectionEnd = lines.length;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const secMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      if (sectionStart !== -1) {
        sectionEnd = i;
        break;
      }
      if (secMatch[1] === section) {
        sectionStart = i;
      }
    }
  }

  const newEntry = `${key}=${serializedValue}`;

  if (sectionStart === -1) {
    // Append new section at end
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
      lines.pop();
    }
    lines.push('', `[${section}]`, newEntry, '');
  } else {
    // Replace existing key (including multi-line values) or insert before sectionEnd
    let replaced = false;
    for (let i = sectionStart + 1; i < sectionEnd; i++) {
      const line = lines[i];
      const eqIdx = line.indexOf('=');
      if (eqIdx !== -1 && line.slice(0, eqIdx).trim() === key) {
        let endIdx = i;
        let depth = countDelimiterDelta(line.slice(eqIdx + 1));
        while (depth > 0 && endIdx + 1 < sectionEnd) {
          endIdx++;
          depth += countDelimiterDelta(lines[endIdx]);
        }
        lines.splice(i, endIdx - i + 1, newEntry);
        replaced = true;
        break;
      }
    }
    if (!replaced) {
      let insertAt = sectionEnd;
      while (insertAt > sectionStart + 1 && lines[insertAt - 1].trim() === '') {
        insertAt--;
      }
      lines.splice(insertAt, 0, newEntry);
    }
  }

  writeFileAtomic(projectFile, lines.join(eol));
}

/**
 * Removes a key from a section in project.godot.
 */
export function removeProjectGodotSetting(projectFile, section, key) {
  const raw = fs.readFileSync(projectFile, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  let inTarget = false;
  let removed = false;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const secMatch = trimmed.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      inTarget = secMatch[1] === section;
      continue;
    }
    if (inTarget) {
      const eqIdx = lines[i].indexOf('=');
      if (eqIdx !== -1 && lines[i].slice(0, eqIdx).trim() === key) {
        let endIdx = i;
        let depth = countDelimiterDelta(lines[i].slice(eqIdx + 1));
        while (depth > 0 && endIdx + 1 < lines.length) {
          endIdx++;
          depth += countDelimiterDelta(lines[endIdx]);
        }
        lines.splice(i, endIdx - i + 1);
        removed = true;
        break;
      }
    }
  }

  if (removed) {
    writeFileAtomic(projectFile, lines.join(eol));
  }
  return removed;
}

/**
 * Builds a Godot InputMap action dictionary string for project.godot.
 */
export function buildInputActionValue(keys = [], { deadzone = 0.2 } = {}) {
  const events = keys.map((spec) => {
    if (typeof spec === 'string') {
      const keycode = keyNameToGodotKeycode(spec);
      return `Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":${keycode},"physical_keycode":${keycode},"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)`;
    }
    if (spec && typeof spec === 'object' && spec.type === 'mouse') {
      const btn = Number(spec.button ?? 1);
      return `Object(InputEventMouseButton,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"button_mask":0,"position":Vector2(0, 0),"global_position":Vector2(0, 0),"factor":1.0,"button_index":${btn},"canceled":false,"pressed":false,"double_click":false,"script":null)`;
    }
    if (spec && typeof spec === 'object' && spec.type === 'joypad_button') {
      const btn = Number(spec.button ?? 0);
      return `Object(InputEventJoypadButton,"resource_local_to_scene":false,"resource_name":"","device":-1,"button_index":${btn},"pressure":0.0,"pressed":false,"script":null)`;
    }
    throw new Error(`Unsupported input event specification: ${JSON.stringify(spec)}`);
  });

  return `{\n"deadzone": ${deadzone},\n"events": [${events.join(', ')}]\n}`;
}

const KEY_CODES = {
  space: 32,
  enter: 4194309,
  escape: 4194305,
  tab: 4194306,
  backspace: 4194308,
  left: 4194319,
  up: 4194320,
  right: 4194321,
  down: 4194322,
  shift: 4194325,
  ctrl: 4194326,
  alt: 4194328,
};

function keyNameToGodotKeycode(name) {
  const lower = name.trim().toLowerCase();
  if (lower in KEY_CODES) return KEY_CODES[lower];
  if (lower.length === 1 && lower >= 'a' && lower <= 'z') {
    return lower.toUpperCase().charCodeAt(0);
  }
  if (lower.length === 1 && lower >= '0' && lower <= '9') {
    return lower.charCodeAt(0);
  }
  const fMatch = lower.match(/^f(\d{1,2})$/);
  if (fMatch) {
    return 4194331 + Number(fMatch[1]);
  }
  throw new Error(`Unknown key name "${name}". Use a-z, 0-9, f1-f12, space, enter, escape, tab, left/right/up/down, shift, ctrl, alt.`);
}

export function stripQuotes(str) {
  if (str.length >= 2 && str.startsWith('"') && str.endsWith('"')) {
    return str.slice(1, -1);
  }
  return str;
}
