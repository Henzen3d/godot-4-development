# Contributing to `godot-4-development`

Thank you for helping improve this Godot 4.x AI agent skill and MCP server!

## Local Validation (Required Before PR)

Run both checks from the repository root (the same checks enforced by `.github/workflows/ci.yml`):

```bash
node tests/validate-docs.mjs
npm --prefix godot-mcp test
```

## Guidelines

1. **Keep `SKILL.md` lean:** detailed guidance belongs in `references/*.md`, `references/patterns/*.md`, or `references/blueprints/*.md`, loaded on demand.
2. **Engine accuracy (Godot 4.3–4.8):** do not reintroduce Godot 3.x APIs (`yield`, `KinematicBody`, `.instance()`, bare `onready`/`export`). Verify version-sensitive claims against a real Godot 4.x binary when possible and note which version was tested.
3. **Blueprint contract (`references/blueprints/*.md`):**
   - Include YAML frontmatter (`blueprint`, `engine_min`, `tested_with`, `scope`, `companions` with 1–3 valid paths).
   - Keep all sections `## 0.` through `## 8.` intact and stay within the **260-line limit**.
   - Link every new blueprint and pattern inside `references/blueprints/INDEX.md`.
   - Use **generic mechanical genre names** for filenames and headings. Never commit copyrighted game assets, logos, dialogue, or level data; reference commercial titles only as comparative triggers.
4. **Zero-dependency MCP (`godot-mcp/`):** keep the bundled Node.js 20+ server dependency-free (no `npm install` required) and pure GDScript 2.0 (no `.NET` requirement). Add a Node unit test under `godot-mcp/tests/` for any new or fixed tool behavior.
5. **No hardcoded local paths or giant binaries:** use relative markdown links only, and keep images compressed so the repository remains fast to clone and install.
6. **Headless test honesty:** if adding GDScript test runners, remember Godot exits `0` on `SCRIPT ERROR` and `--quit-after` — follow `references/testing-and-ci.md` (return-`true` sentinel + failing watchdog).

## Updating Metadata

When adding or renaming files, keep `MANIFEST.md` (version & changelog) and `README.md` (repository tree) in sync.
