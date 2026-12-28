# Bundle Manifest

**Version:** 2.12.0  
**Updated:** 2026-12-28  
**Target Engine:** Godot Engine 4.x (skill references 4.0–4.8; blueprints floor 4.3+; bundled MCP runtime bridge 4.5+ for `Logger`, tested on 4.8-stable; `.NET 10+` only for C# builds)

---

## Package Structure

- `SKILL.md` — Main router and operational manual (Agent Skills frontmatter with `license: MIT` and `metadata`).
- `README.md` — Overview, one-line installs, prompt showcase, blueprint catalog, and MCP setup.
- `CHANGELOG.md` — Full release history (`v2.3` – `v2.11.0`).
- `CONTRIBUTING.md` — Local validation commands, blueprint contract, and PR rules.
- `SECURITY.md` — Threat model, loopback/token mitigations, and private vulnerability reporting.
- `LICENSE` — MIT License.
- `.claude-plugin/` — `plugin.json` and `marketplace.json` for Claude Code plugin installs.
- `.github/` — CI workflow (`workflows/ci.yml`), issue templates, and PR template.
- `godot-mcp/` — Zero-dependency Node.js 20+ MCP server (`@henzen3d/godot-mcp`, 65 tools, `full`/`compact` modes, `server.json` MCP Registry manifest), `addons/godot_mcp_bridge/` (pure GDScript EditorPlugin `6550` + Runtime Bridge `9090`), `examples/`, `tests/`, `README.md` (EN), `README.pt-BR.md`, and `LICENSE`.
- `references/` (14 topic guides):
  - `gdscript-4.x.md`, `scenes-and-nodes.md`, `tscn-and-project-files.md`, `physics-2d-3d.md`, `ui.md`, `animation.md`, `audio.md`, `shaders.md`, `networking.md`, `testing-and-ci.md`, `export-and-release.md`, `ecosystem-addons.md`, `assets-starter-kit.md`, `godot-mcp-tools.md`.
- `references/patterns/` — 8 reusable modules (`game-shell`, `game-loop-workflow`, `grid-logic`, `combat-and-damage`, `spawning-and-difficulty`, `precision-mobility`, `pathfinding-and-navigation`, `procedural-chunk-worlds`).
- `references/blueprints/` — `INDEX.md` router + 15 vertical-slice game blueprints.
- `tests/` — `validate-docs.mjs` (automated frontmatter, link, JSON, and plugin manifest checks) and `eval-suite.md` (A/B benchmark protocol).
- Root illustrative banners (`Character_jumping_into_game_engine_202608161833.jpeg`, `Robot_building_game_level_2K_202608161836.jpeg`).

---

## Design Philosophy

1. **Agile Routing:** `SKILL.md` stays lean and decision-oriented, loading detailed references on demand to keep token costs low.
2. **Production-Ready Code:** Recipes use typed GDScript 2.0, modern annotations, and idiomatic Godot 4.x patterns.
3. **Decoupling & Modularity:** Composition over inheritance, Custom Resources, and "Call Down, Signal Up."
4. **English Default:** All primary docs and code are English for global search and model performance; Portuguese companion docs sit alongside (`godot-mcp/README.pt-BR.md`).

---

## MCP Compatibility Snapshot (as of 2026-12-28)

- **Bundled `godot-mcp/`** (zero-dependency Node.js 20+, pure GDScript 2.0, 65 tools): EditorPlugin (`127.0.0.1:6550`) + debug-only Runtime Bridge (`127.0.0.1:9090`, 4.5+ `Logger`, HTTP/non-JSON drop, optional `GODOT_MCP_TOKEN`, 1 MB buffer cap, 8-client cap).
- **`tugcantopaloglu/godot-mcp`** (Node.js, 4.4+, 170 tools, compact mode, per-run bridge port).
- **`IvanMurzak/Godot-MCP`** (AssetLib #5245, Apache-2.0, C# addon + `godot-cli`, `.NET` editor required).

**Discovery Policy:** Always inspect the active session's tool schema before invoking commands (compact mode: `godot_catalog` → `godot_call`).

---

## Security & Validation Policy

- Full threat model and mitigations live in [`SECURITY.md`](SECURITY.md).
- Multi-level verification: static validation (`--check-only --script`), scene/class import (`--import`), headless sentinel/watchdog runner (`references/testing-and-ci.md`), and runtime playtests when supported.
- Release history has moved to [`CHANGELOG.md`](CHANGELOG.md).
