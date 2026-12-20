import fs from 'node:fs';
import path from 'node:path';
import { getConfig } from '../config.mjs';

/**
 * Ensures a project directory is valid, exists, and respects GODOT_MCP_ALLOWED_DIRS.
 */
export function resolveProjectRoot(projectPath) {
  if (!projectPath || typeof projectPath !== 'string') {
    throw new Error('projectPath is required and must be a non-empty string.');
  }
  const resolved = path.resolve(projectPath);
  const real = fs.existsSync(resolved) ? fs.realpathSync(resolved) : resolved;

  assertAllowedRoot(real);

  if (!fs.existsSync(real) || !fs.statSync(real).isDirectory()) {
    throw new Error(`Project directory does not exist: ${resolved}`);
  }
  return real;
}

/**
 * Validates that a candidate absolute path stays inside at least one allowed directory
 * when GODOT_MCP_ALLOWED_DIRS is configured.
 */
export function assertAllowedRoot(targetPath) {
  const { allowedDirs } = getConfig();
  if (allowedDirs.length === 0) return;

  const normalizedTarget = normalizeForCompare(
    fs.existsSync(targetPath) ? fs.realpathSync(targetPath) : path.resolve(targetPath)
  );

  const ok = allowedDirs.some((dir) => {
    const normalizedDir = normalizeForCompare(
      fs.existsSync(dir) ? fs.realpathSync(dir) : path.resolve(dir)
    );
    return normalizedTarget === normalizedDir || normalizedTarget.startsWith(normalizedDir + path.sep);
  });

  if (!ok) {
    throw new Error(`Path "${targetPath}" is outside GODOT_MCP_ALLOWED_DIRS.`);
  }
}

/**
 * Resolves a project-relative path (supports `res://` prefix or plain relative path)
 * and prevents directory traversal outside the project root.
 */
export function resolveResPath(projectRoot, resOrRelPath) {
  const root = resolveProjectRoot(projectRoot);
  if (!resOrRelPath || typeof resOrRelPath !== 'string') {
    throw new Error('filePath is required.');
  }

  let cleaned = resOrRelPath.trim();
  if (cleaned.startsWith('res://')) {
    cleaned = cleaned.slice('res://'.length);
  }
  if (path.isAbsolute(cleaned)) {
    const candidate = path.resolve(cleaned);
    assertInsideRoot(root, candidate);
    return candidate;
  }

  cleaned = cleaned.replace(/^[/\\]+/, '');
  const candidate = path.resolve(root, cleaned);
  assertInsideRoot(root, candidate);
  return candidate;
}

export function toResPath(projectRoot, absPath) {
  const root = path.resolve(projectRoot);
  const abs = path.resolve(absPath);
  assertInsideRoot(root, abs);
  const rel = path.relative(root, abs).split(path.sep).join('/');
  return `res://${rel}`;
}

function assertInsideRoot(root, candidate) {
  const normRoot = normalizeForCompare(root);
  const normCandidate = normalizeForCompare(candidate);
  if (normCandidate !== normRoot && !normCandidate.startsWith(normRoot + path.sep)) {
    throw new Error(`Path traversal blocked: "${candidate}" escapes project root "${root}".`);
  }
}

function normalizeForCompare(p) {
  const resolved = path.resolve(p).replace(/[/\\]+$/, '');
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Writes text atomically via a temporary file in the same directory.
 */
export function writeFileAtomic(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

/**
 * Ensures the given directory contains a project.godot file.
 */
export function assertGodotProject(projectRoot) {
  const root = resolveProjectRoot(projectRoot);
  const projectFile = path.join(root, 'project.godot');
  if (!fs.existsSync(projectFile)) {
    throw new Error(`No project.godot found in "${root}".`);
  }
  return { root, projectFile };
}
