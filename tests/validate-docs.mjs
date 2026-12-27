import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PATTERNS_DIR = path.join(REPO_ROOT, 'references', 'patterns');
const BLUEPRINTS_DIR = path.join(REPO_ROOT, 'references', 'blueprints');
const INDEX_PATH = path.join(BLUEPRINTS_DIR, 'INDEX.md');

const errors = [];

function parseFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) return null;
  const data = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    let val = line.slice(colon + 1).trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      val = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      val = val.replace(/^["']|["']$/g, '');
    }
    data[key] = val;
  }
  return data;
}

function checkMarkdownLinks(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  // Strip fenced code blocks so example snippets are not checked as links
  const withoutCode = content.replace(/```[\s\S]*?```/g, '');
  const re = /\[[^\]]*\]\(([^)]+)\)/g;
  let m;
  while ((m = re.exec(withoutCode)) !== null) {
    const target = m[1].trim().split('#')[0];
    if (!target || /^(https?:|mailto:|file:)/i.test(target)) continue;
    const resolved = path.resolve(path.dirname(filePath), target);
    if (!fs.existsSync(resolved)) {
      errors.push(`Broken link in ${path.relative(REPO_ROOT, filePath)}: -> ${m[1]}`);
    }
  }
}

function checkBacktickRefs(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  const re = /`(references\/[a-zA-Z0-9._/-]+\.md)`/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const resolved = path.join(REPO_ROOT, m[1]);
    if (!fs.existsSync(resolved)) {
      errors.push(`Missing referenced path in ${path.relative(REPO_ROOT, filePath)}: ${m[1]}`);
    }
  }
}

// 1. Validate patterns
const indexContent = fs.readFileSync(INDEX_PATH, 'utf8');
const patternFiles = fs.readdirSync(PATTERNS_DIR).filter((f) => f.endsWith('.md')).sort();
if (patternFiles.length === 0) errors.push('No pattern files found in references/patterns/');
for (const file of patternFiles) {
  const full = path.join(PATTERNS_DIR, file);
  const content = fs.readFileSync(full, 'utf8');
  const fm = parseFrontmatter(content);
  if (!fm) {
    errors.push(`Missing YAML frontmatter in references/patterns/${file}`);
    continue;
  }
  for (const key of ['pattern', 'engine_min', 'tested_with']) {
    if (!fm[key]) errors.push(`Missing frontmatter key "${key}" in references/patterns/${file}`);
  }
  if (!indexContent.includes(`(${`../patterns/${file}`})`)) {
    errors.push(`Pattern ${file} is not linked in references/blueprints/INDEX.md`);
  }
  checkMarkdownLinks(full);
  checkBacktickRefs(full);
}

// 2. Validate blueprints
const blueprintFiles = fs
  .readdirSync(BLUEPRINTS_DIR)
  .filter((f) => f.endsWith('.md') && f !== 'INDEX.md')
  .sort();

if (blueprintFiles.length === 0) errors.push('No blueprint files found in references/blueprints/');

for (const file of blueprintFiles) {
  const full = path.join(BLUEPRINTS_DIR, file);
  const content = fs.readFileSync(full, 'utf8');
  const fm = parseFrontmatter(content);
  if (!fm) {
    errors.push(`Missing YAML frontmatter in references/blueprints/${file}`);
    continue;
  }
  for (const key of ['blueprint', 'engine_min', 'tested_with', 'scope', 'companions']) {
    if (!fm[key]) errors.push(`Missing frontmatter key "${key}" in references/blueprints/${file}`);
  }
  if (Array.isArray(fm.companions)) {
    if (fm.companions.length === 0 || fm.companions.length > 3) {
      errors.push(`Blueprint ${file} must list 1..3 companions (found ${fm.companions.length})`);
    }
    for (const comp of fm.companions) {
      const compPath = path.join(REPO_ROOT, comp);
      if (!fs.existsSync(compPath)) {
        errors.push(`Missing companion in ${file}: ${comp}`);
      }
    }
  }
  if (!indexContent.includes(`(${file})`)) {
    errors.push(`Blueprint ${file} is not linked in references/blueprints/INDEX.md`);
  }
  for (const sec of ['## 0.', '## 1.', '## 2.', '## 3.', '## 4.', '## 5.', '## 6.', '## 7.', '## 8.']) {
    if (!content.includes(sec)) {
      errors.push(`Blueprint ${file} missing section "${sec}"`);
    }
  }
  const lineCount = content.split(/\r?\n/).length;
  if (lineCount > 260) {
    errors.push(`Blueprint ${file} exceeds 260-line budget (${lineCount} lines)`);
  }
  checkMarkdownLinks(full);
  checkBacktickRefs(full);
}

// 3. Validate top-level docs, CI workflow, and all topic reference guides
const ciPath = path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml');
if (!fs.existsSync(ciPath)) {
  errors.push('Missing CI workflow: .github/workflows/ci.yml');
}

const refsDir = path.join(REPO_ROOT, 'references');
const topicGuideFiles = fs
  .readdirSync(refsDir)
  .filter((f) => f.endsWith('.md'))
  .sort();

const docsToCheck = [
  'SKILL.md',
  'README.md',
  'MANIFEST.md',
  'references/blueprints/INDEX.md',
  ...topicGuideFiles.map((f) => `references/${f}`),
];
for (const rel of docsToCheck) {
  const full = path.join(REPO_ROOT, rel);
  if (fs.existsSync(full)) {
    checkMarkdownLinks(full);
    checkBacktickRefs(full);
  }
}

if (errors.length > 0) {
  console.error(`DOC VALIDATION FAILED (${errors.length} issue(s)):`);
  for (const err of errors) console.error('  - ' + err);
  process.exit(1);
}

console.log(
  `DOC VALIDATION PASSED: ${topicGuideFiles.length} topic guides, ${patternFiles.length} patterns, ${blueprintFiles.length} blueprints, CI workflow present, all links & frontmatter valid.`
);
