# Changelog

All notable changes to `godot-4-development` are documented here.

## [2.12.1] — 2026-12-28
- **Zero-config automatic bridge auth token:**
  - When `GODOT_MCP_TOKEN` is unset, both `@henzen3d/godot-mcp` (Node) and `addons/godot_mcp_bridge/` (GDScript) now automatically share a random 128-bit token stored in a user-local file (`%APPDATA%\godot-mcp\token` on Windows, `$XDG_CONFIG_HOME/godot-mcp/token` or `~/.config/godot-mcp/token` on macOS/Linux; override via `GODOT_MCP_TOKEN_FILE`).
  - Remains **fail-closed** with zero manual environment setup required; `bridge_install` pre-creates the token file (`0600` on Unix) and `project_run` forwards `GODOT_MCP_TOKEN` directly to the spawned Godot process.
  - Explicit `GODOT_MCP_TOKEN` still takes priority, and `GODOT_MCP_ALLOW_EMPTY_TOKEN=1` remains available as an opt-out.
- **Version lockstep:** bumped `.claude-plugin/plugin.json`, `godot-mcp/package.json`, `godot-mcp/server.json`, `config.mjs`, `plugin.cfg`, `SKILL.md`, `MANIFEST.md`, `SECURITY.md`, and `CHANGELOG.md` to **`2.12.1`**.

## [2.12.0] — 2026-12-28
- **Security hardening (Mistral / Grok / DeepSeek triple audit — verified on Godot 4.8-stable & Node):**
  - **Fail-closed bridge auth:** `runtime_bridge.gd` and `editor_server.gd` now generate a random 128-bit session token via `Crypto` when `GODOT_MCP_TOKEN` is unset (unless explicit opt-in `GODOT_MCP_ALLOW_EMPTY_TOKEN=1`).
  - **UTF-8 safe byte buffering & caps:** switched both servers from `String` char-count buffers to raw `PackedByteArray` buffers split on `0x0A` (fixing multi-byte UTF-8 split corruption and the 4× memory-cap bypass); clamped `maxDepth` to `1..64`; returned normalized path from `JsonRpc.sanitize_output_path()` (segment-aware `..`/`.` check, scheme-only/colon rejection, `.png`-only).
  - **`bridge-client.mjs`:** fixed hang on leading empty response lines and bounded inbound response buffer at `8 MiB`.
  - **Path containment & symlink defense (`paths.mjs`, `bridge-tools.mjs`, `advanced-tools.mjs`, `script-tools.mjs`):** added `canonicalAllowMissing()` + `fs.realpathSync.native()` containment check, hardened `writeFileAtomic()` (`mkdtempSync` + `openSync('wx', 0o600)` + symlink refusal), routed `bridge_install`/`uninstall`, `capture_movie`, `project_export`, and `scenePath` through `resolveResPath()`, and moved `godot_run_headless_script` `extraArgs` after `--`.
  - **Transport & tool robustness:** guarded `server.mjs` against `null`/malformed JSON-RPC requests and async rejections; blocked prototype pollution in `project-godot.mjs` (`Object.create(null)` + dangerous-key rejection + single-line guard); fixed `project_edit_file` `$&` corruption and empty `target`; added runtime `assertSchema()` in `invokeTool()`/`godot_call`; replaced single `runningGameProcess` with per-project `Map` + `spawn` error listener + awaited `stopChild()`.
- **Blueprint & pattern hardening (all 15 blueprints now audited!):**
  - `falling-block-puzzle.md`: Y-down SRS kick convention, seeded Fisher–Yates shuffle (not global `Array.shuffle()`), hidden-buffer top-out, B2B `1.5×` + combo formulas, gravity curve.
  - `metroidvania.md` & `precision-mobility.md`: JSON-safe `last_bench: {room_path, marker_name}`, `last_entry_door_id` re-arm on `body_exited` + `0.2 s` grace, explicit `pogo_grace_timer = 0.06 s`, `velocity.y = 0.0` on dash enter, complete numeric defaults.
  - `endless-runner-3d.md`: fixed Godot 4.8 `CapsuleShape3D` sticky radius clamp (`stand_radius = 0.4`, radius-before-height, `- (stand_height - h) * 0.5` offset, ceiling clearance check), cross-chunk `last_row_z` spacing, complete jump/slide constants.
  - `platformer-2d.md`, `run-and-gun-boss-rush.md`, `horde-survival.md`: single-arbiter stomp/parry handlers, unified `jump_height = 112`, Boss Rush combat table + phase floors + `0.03–0.08 s` hitstop token + state-machine scheduler, Horde numeric contract + `GEM_MERGE_THRESHOLD = 150` / `GEM_HARD_CAP = 200` + `boss_defeated` victory + `debug_*` hooks.
- **Version lockstep:** bumped `.claude-plugin/plugin.json`, `godot-mcp/package.json`, `godot-mcp/server.json`, `config.mjs`, `plugin.cfg`, `SKILL.md`, `MANIFEST.md`, and `CHANGELOG.md` to **`2.12.0`**.

## [2.11.1] — 2026-12-28
- Renamed bundled MCP package to version-agnostic **`@henzen3d/godot-mcp`** (`publishConfig.access: "public"`, `mcpName: "io.github.Henzen3d/godot-mcp"`), aligned `serverVersion` / `plugin.cfg` / tests to `2.11.1`.
- Added official MCP Registry manifest `godot-mcp/server.json` (`2025-12-11` schema) and cross-checked `package.json` ↔ `server.json` parity in `tests/validate-docs.mjs`.

## [2.11.0] — 2026-12-28
- **Security hardening (`godot-mcp/addons/godot_mcp_bridge/`):**
  - `runtime_bridge.gd` skips startup completely in exported release builds (`if not OS.is_debug_build(): return`).
  - Both `runtime_bridge.gd` and `editor_server.gd` immediately disconnect any client sending lines that do not start with `{` (blocks browser HTTP/cross-origin `POST` traffic), cap line buffers at `1 MB`, cap concurrent clients at `8`, and restrict screenshot `outputPath` values to `.png` under `user://` or `res://` with no `..` segments.
  - Added optional shared-secret authentication via `GODOT_MCP_TOKEN` (constant-time compare in `McpJsonRpcPeer`, sent automatically by `bridge-client.mjs`).
- **Packaging & discoverability:**
  - Added `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` for Claude Code plugin installation.
  - Translated `godot-mcp/README.md` to English (default) and moved Portuguese docs to `godot-mcp/README.pt-BR.md`; documented `GODOT_MCP_TOKEN`, `GODOT_MCP_BRIDGE_TIMEOUT_MS`, `GODOT_MCP_CLI_TIMEOUT_MS`, and `,` separators.
  - Cleaned hardcoded `d:/Projetos` paths in `godot-mcp/examples/*.json` and added `mcp-config.windows.json`.
  - Added `SECURITY.md`, `.gitignore`, `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`, `godot-mcp/LICENSE`, and `godot-mcp/addons/godot_mcp_bridge/{icon.svg,README.md}`.
  - Completed `godot-mcp/package.json` metadata (`repository`, `homepage`, `bugs`, `author`, `files`, expanded `keywords`) and aligned `serverVersion` / `plugin.cfg` to `2.11.0` (author `Henzen3d`).
  - Refactored `README.md` opening, one-line installs (Claude Code plugin + `npx skills add` + bash/PowerShell), prompt showcase, 15-blueprint index, and moved external MCP servers to `references/godot-mcp-tools.md`.
  - Refined `SKILL.md` frontmatter triggers + `metadata` block; moved changelog out of `MANIFEST.md` into `CHANGELOG.md`.
  - Upgraded `.github/workflows/ci.yml` (`ubuntu` + `windows`, Node `20` + `22`, `permissions`, `concurrency`, `workflow_dispatch`) and expanded `tests/validate-docs.mjs` (frontmatter, JSON examples, plugin manifests, and extra docs).

## [2.10.0] — 2026-12-27
- **`snake.md` ("Cozy Orchard"):** technical audit + procedural art-direction upgrade (continuous tapered tubular body, 2.5D shadows, swallow bulge, food-tracking pupils, tongue flick, anticipation mouth, cheek puff, X-eyes crash, coral fruit + diamond bonus w/ `draw_arc`, `PeekPreview`, `ControlHint`, debug hooks).
- **`voxel-sandbox-3d.md` & `procedural-chunk-worlds.md`:** fixed CW front-face winding (`BoxMesh`), feet-origin inset AABB, chunk-local vertices + `create_trimesh_shape()`, bedrock at `y == 0`, DDA `floori()` + `step == 0` guards, `BlockHighlight` `+0.5`, `vertex_color_use_as_albedo`, 3-neighbor AO, corner `if`s, initial `-25°` pitch.
- **`tower-defense.md` & `pathfinding-and-navigation.md`:** locked M1 Open-Grid Mazing, pocket-safe blocking check (every unique active enemy cell), full numeric tables, `sim_dt` speed parity, remaining-distance `First`, `1280×720` layout + `MOUSE_FILTER_IGNORE`, `--fixed-fps 60` parity test.
- **`fps-arena-3d.md` & `godot-mcp-tools.md`:** hitscan `collide_with_areas = true`, enemy i-frames / gun hitstop overrides, verified runtime `NavigationServer3D` bake, arena/enemy/infinite-reserve ammo numbers, Jolt hand-written `DEFAULT` note, `mouse_motion` caveat.
- Upgraded `README.md` with badges/verified table, added `CONTRIBUTING.md`, tagged `v2.10.0`.

## [2.9] — 2026-12-27
- Hardened `references/testing-and-ci.md` (`SceneTree` return-`true` sentinel + failing watchdog timer).
- Audited `chess.md` (mandatory Pos 3–5 perft, repetition key, `PackedInt32Array.duplicate()`, thread safety, procedural silhouettes, `PromotionModal` under `CanvasLayer`, UCI replay saves, mate-on-100th-half-move test).
- Audited `rts-vertical-slice.md` (locked 2D top-down, fixed AI pop deadlock, combat override, typed `TeamEconomy`, `AStarGrid2D` traps, autonomous-AI `--fixed-fps 60` test).
- Added `references/assets-starter-kit.md` (procedural + CC0 guide).

## [2.8] — 2026-12-27
- Added `.github/workflows/ci.yml`, `references/testing-and-ci.md`, `references/export-and-release.md`, `references/ecosystem-addons.md`, and `references/patterns/game-loop-workflow.md`.
- Added Godot 4.8 notes (`GH-122510`, `GH-122848`, `GH-119052`, `GH-121364`, `GH-121465`) and I18n (`tr()`, `TranslationServer`) to `references/ui.md`.

## [2.7] — 2026-12-27
- Added Wave 2 & Wave 3 blueprints (10 added, 15 total), `tests/validate-docs.mjs`, and `tests/eval-suite.md`.

## [2.6] — 2026-12-27
- Added 7 shared patterns (`references/patterns/`), `references/blueprints/INDEX.md`, and 5 MVP blueprints (`snake`, `platformer-2d`, `horde-survival`, `endless-runner-3d`, `chess`).

## [2.5] — 2026-12-27
- Fixed bundled `runtime_bridge.gd` (`OS.add_logger()` error capture, `InputEventAction` dispatch, hitstop-safe `action_tap`, `timeScale`) and `bridge-tools.mjs` (plugin-preserving install/uninstall, `userArgs`). Compressed root JPEG banners (~3.35 MB → ~418 KB).

## [2.4] — 2026-12-19
- Code recipe fixes, Godot 4.5–4.8 accuracy pass, text scene format refresh, MCP ecosystem refresh, MIT frontmatter.

## [2.3] — 2026-12-19
- Godot 4.6–4.8 update (`Trail3D`, UI sounds, doc-comment admonitions, symbol renaming, Web Audio/editor fixes, `.NET 10+`, LSP changes).
