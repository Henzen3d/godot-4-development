# Bundle Manifest

**Version:** 2.10  
**Updated:** 2026-12-27  
**Target Engine:** Godot Engine 4.x (4.0–4.8, GDScript 2.0 / .NET 10+ on 4.8; blueprints floor 4.3+)

---

## Package Structure

- `SKILL.md` — Main router and essential operations manual (Agent Skills frontmatter with `license: MIT`).
- `references/gdscript-4.x.md` — Complete guide to GDScript 2.0, static typing, annotations, `await`, Callables, lambdas, Custom Resources, save/load, and 4.8 tooling notes.
- `references/scenes-and-nodes.md` — Node architecture, scene trees, "Call Down, Signal Up" rule, lifecycle, Signal Bus, safe spawning, and threaded scene loading.
- `references/tscn-and-project-files.md` — Safe text editing rules for `.tscn`, `.tres`, `.uid`, `project.godot`, `InputMap`, standard project layout, and headless verification commands.
- `references/physics-2d-3d.md` — 2D/3D physics simulation (`CharacterBody`), movement, collisions, raycasts, hitboxes, navigation, and the 4.6+ Jolt default.
- `references/ui.md` — Godot 4 UI system, Containers, Anchor Presets, Size Flags, themes, focus navigation, 4.8 theme sound items, 4.8 UI notes, and I18n (`tr()`, `TranslationServer`).
- `references/animation.md` — `AnimationPlayer`, `AnimationTree` (StateMachine/BlendTree), SpriteFrames, `Tween` recipes, `Trail3D`, and the reworked 4.6+ IK.
- `references/audio.md` — Audio system, audio buses, `AudioStreamRandomizer`, polyphony, pooled SFX, music crossfades, and 4.8 UI/Web audio notes.
- `references/shaders.md` — 2D (`canvas_item`) and 3D (`spatial`) shaders, uniforms, screen-reading textures, instance uniforms, and practical effects.
- `references/networking.md` — High-level multiplayer, scene synchronization, annotated RPCs, authority notes, and HTTP integration.
- `.github/workflows/ci.yml` — GitHub Actions CI running doc/frontmatter/link validation and bundled `godot-mcp` unit tests on push and pull requests.
- `references/testing-and-ci.md` — Exit-code-safe `SceneTree` headless runner, smoke/soak checks, GUT/gdUnit4 CLI commands, and Godot 4.8 CI template.
- `references/export-and-release.md` — Pre-export hygiene (stripping MCP bridge), headless CLI export, Web COOP/COEP & audio pitfalls, Android 4.8, and ship checklist.
- `references/ecosystem-addons.md` — Curated MIT Godot 4 addons (zero-dependency default; safe adoption checklist).
- `references/assets-starter-kit.md` — Two-tier starter asset strategy (zero-binary procedural props, curated 100% CC0 sources, and `.glb` `VisualRoot` drop-in contract).
- `references/godot-mcp-tools.md` — Operational manual for Godot MCP servers (bundled `godot-mcp/` + external ecosystem, discovery, headless/editor bridge/runtime, security, and playtesting).
- `references/patterns/` — 8 reusable cross-game mechanics & workflow modules (`game-shell`, `game-loop-workflow`, `grid-logic`, `combat-and-damage`, `spawning-and-difficulty`, `precision-mobility`, `pathfinding-and-navigation`, `procedural-chunk-worlds`).
- `references/blueprints/` — `INDEX.md` router + 15 vertical-slice game blueprints (MVP: `snake`, `platformer-2d`, `horde-survival`, `endless-runner-3d`, `chess`; Wave 2: `tower-defense`, `run-and-gun-boss-rush`, `metroidvania`, `fps-arena-3d`, `brick-breaker`, `one-button-flyer`; Wave 3: `rts-vertical-slice`, `voxel-sandbox-3d`, `falling-block-puzzle`, `paddle-duel`).
- `tests/validate-docs.mjs` — Automated frontmatter, companion path, section contract, line budget, and markdown link validator.
- `tests/eval-suite.md` — Standardized A/B benchmark prompts and scoring rubric for cross-agent game-generation testing.

---

## Design Philosophy

1. **Agile Routing:** `SKILL.md` remains lean and decision-oriented, loading detailed reference files on-demand to optimize token and context usage.
2. **Production-Ready Code:** All code recipes use static typing in GDScript 2.0, modern annotations, and idiomatic Godot 4.x patterns.
3. **Decoupling & Modularity:** Continuous emphasis on Custom Resources, global Signal Buses, and composition over inheritance.

---

## Provenance and MCP Compatibility

This bundle is designed to operate resiliently across multiple Godot MCP environments (snapshot as of 2026-12-19):
- **`tugcantopaloglu/godot-mcp`** (Node.js, fork of `Coding-Solo/godot-mcp`, requires Godot 4.4+): **170 tools** spanning project management, headless and editor-bridged scene operations, nodes, scripts, resources, UI, audio, physics, networking, input injection, and the runtime bridge. Includes `validate_script(s)`, `get_project_diagnostics`, `gdscript_lsp`, `gdscript_rename`, `lookup_godot_api`, `run_project_tests` (GUT/gdUnit4), `capture_movie`, `manage_ci_pipeline`, and undoable edits in the open editor (`editor_bridge`, `editor_get_state`, `editor_edit`). Supports `GODOT_MCP_TOOL_MODE=compact` (2 tools, ~170 tokens instead of ~25k), `GODOT_PATH`, and `GODOT_MCP_ALLOWED_DIRS`. `run_project` installs the runtime bridge on a per-run loopback port; TCP `127.0.0.1:9090` applies only to a manually registered `McpInteractionServer` autoload.
- **`IvanMurzak/Godot-MCP` (Godot Asset Library #5245, Apache-2.0)**: C# editor addon + `godot-cli` for the **.NET** build of Godot 4.3–4.8 (tested in CI on 4.3 through 4.8). Exposes an RQL-based toolset (`rql-query`, `rql-mutate`, `rql-schema`, `script-*`, `csharp-exec`, `screenshot-*`, `game-run`, opt-in `console-*`/`reflection-*`/`runtime-errors-*`) rather than one tool per operation. The addon opens no port and connects out to ai-game.dev (cloud, default) or a local GameDev-MCP-Server; installed via `godot-cli install-plugin` or AssetLib (C# solution and NuGet references required).

**Discovery Policy:** The AI agent should never assume the presence of a hardcoded MCP tool name without first inspecting the schema exposed by the active agent/Godot MCP session (in compact mode: `godot_catalog` → `godot_call`).

---

## Security and Validation Policy

- **Path Traversal Prevention:** All file operations must sanitize paths, ensuring they remain strictly within the `res://` scope or project directory (use `GODOT_MCP_ALLOWED_DIRS` where supported).
- **Multi-Level Validation:** A code change is only considered complete after:
  1. *Static Validation:* No syntax or type errors (`godot --headless --check-only --script <file>`, or MCP `validate_script(s)`);
  2. *Scene Validation:* Integrity of nodes and resource references in `.tscn` (`godot --headless --path <project> --import`);
  3. *Runtime Validation:* Behavior verified visually or via debugger logs when supported by the environment.

---

## Changelog

### 2.10 — 2026-12-27
- **`snake.md` technical audit & "Cozy Orchard" design upgrade (DeepSeek + verified):** handled bonus expiry/solo-bonus victory invariant, 3-key input burst rejection, growing-tick interpolation, wrap-seam skipping, plain `Dictionary` compatibility (4.3+), sentinel runner + debug hooks (`debug_queue_dir`, `debug_set_food`, `debug_set_bonus`), and a full original zero-asset procedural art spec (continuous tapered tubular body with `_stroke` helper, grounded 2.5D drop shadow, swallow bulge, food-tracking pupils, tongue flick, mouth anticipation, cheek puff, crash X-eyes + recoil, plump coral fruit + diamond bonus with `draw_arc` countdown ring, `PeekPreview` card, and `ControlHint` pill).
- **`voxel-sandbox-3d.md` & `procedural-chunk-worlds.md` audit fixes (verified on Godot 4.8):** corrected CW front-face winding, fixed feet-origin pivot + `0.01 m` inset overlap AABB, enforced chunk-local vertices with `Chunk_X_Z.position` and `create_trimesh_shape()`, added `y == 0` bedrock + world bounds, DDA `floori()` + `step == 0` `INF`/`NaN` guard, `BlockHighlight` `+0.5` offset (`1.006`), `vertex_color_use_as_albedo = true`, 3-neighbor vertex AO, independent corner `if`s, initial `-25°` pitch, and `debug_look_at`/`debug_break_target`/`debug_place_target` hooks.
- **`tower-defense.md` & `pathfinding-and-navigation.md` audit fixes (verified on Godot 4.8):** locked M1 to Open-Grid Mazing (`16 × 10`, `(0,5) -> (15,5)` + seeded rocks), fixed side-pocket enemy trapping check (`can_place_obstacle` verifies every unique active enemy cell), added full numeric tower/enemy/armor/slow/early-send/victory tables, `sim_dt := delta * sim_speed` clock rule, remaining-distance `First` metric, `1280×720` layout + `MOUSE_FILTER_IGNORE`, `is_queued_for_deletion()` guard, `debug_*` hooks, and `--fixed-fps 60` `1×` vs `2×` parity test.
- **`fps-arena-3d.md` & `godot-mcp-tools.md` audit fixes (verified on Godot 4.8):** fixed hitscan `collide_with_areas = true` (excluding Layer 3 body), explicitly overrode `combat-and-damage.md` (no enemy i-frames so all 8 Scatter pellets apply, no gun `time_scale` hitstop, `0.4 s` player melee i-frames only), documented verified runtime `NavigationServer3D` bake (`PARSED_GEOMETRY_STATIC_COLLIDERS` + `map_get_iteration_id() != 0`), added arena/enemy/infinite-reserve ammo numbers, Jolt hand-written `DEFAULT` note, short `WeaponRig`, `debug_aim_at`/`debug_spawn_target` hooks, and documented lack of `mouse_motion` in `game_inject_input`.

### 2.9 — 2026-12-27
- **Headless runner hardening (`references/testing-and-ci.md`):** added return-`true` sentinel so aborted `SCRIPT ERROR` tests fail loudly, replaced `--quit-after`-only hang guard with a failing watchdog timer (exit `1`), and updated CI example with `timeout 120` + log scan (verified live on Godot 4.8-stable).
- **`chess.md` audit fixes:** removed conflicting `grid-logic` companion; added M1/M2 split; upgraded mandatory perft gate to include Pos 3 (`D4=43238`), Pos 4 (`D3=9467`), Pos 5 (`D3=62379`), Start D1–D4, Kiwipete D1–D3, rook-capture castling FEN, mate-on-100th-half-move FEN, and stalemate FEN; fixed repetition key (no move counters, legal-EP only); required `PackedInt32Array.duplicate()`, thread `generation`/`_abort`/`wait_to_finish()`, and Web single-thread fallback; replaced Unicode glyphs with procedural `Polygon2D`/`_draw()`; moved `PromotionModal` under `CanvasLayer` with full transaction contract; switched save format to `start_fen` + UCI move replay; added draw result codes, precedence, and `debug_play`/`square_to_screen` hooks.
- **`rts-vertical-slice.md` audit fixes:** locked M1 strictly to 2D top-down (`64×40`, `32 px`, `AStarGrid2D`, `Node2D`, M1a/M1b/M2); fixed AI population deadlock (House priority + order-time pop reservation); explicitly overrode `combat-and-damage.md` (no i-frames, no hitstop, no `Area2D`); added full numeric baseline table, self-constructing buildings, typed `TeamEconomy` (fixing 4.8 `inference_on_variant`), `ATTACK_MOVE` definition, `AStarGrid2D` traps table (`DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES`, `offset`, single `update()`, adjacent free target), depletion/stuck/`_end_match()` guards, `MOUSE_FILTER_IGNORE` + `_unhandled_input`, autonomous-AI `--fixed-fps 60` test, and `debug_select_rect`/`debug_command` hooks.
- **Cross-file alignment & assets guide:** updated `game-shell.md` (gamepad exception + debug hooks), `pathfinding-and-navigation.md` (`AStarGrid2D` invariants), and `godot-mcp-tools.md` (`Logger` 4.5+ note + `mouse_click` window-space/no-drag caveat); added `references/assets-starter-kit.md` (procedural + CC0 guide, paired with companion `godot-4-starter-assets` repo).

### 2.8 — 2026-12-27
- **CI & verification guides:** added `.github/workflows/ci.yml` (runs `tests/validate-docs.mjs` + `godot-mcp` tests) and `references/testing-and-ci.md` (exit-code-safe `SceneTree` runner verified live on Godot 4.8-stable, smoke/soak checks, GUT/gdUnit4, and Godot 4.8 GitHub Actions template).
- **Export & ecosystem guides:** added `references/export-and-release.md` (pre-export MCP cleanup, CLI export, Web COOP/COEP & audio autoplay, Android 4.8, itch.io/Steam checklist) and `references/ecosystem-addons.md` (15 curated MIT Godot 4 addons with zero-dependency-first policy).
- **Open-ended game workflow:** added `references/patterns/game-loop-workflow.md` (one-round clarification, one-page brief, iterative pass budgets, exploit testing, and honest handover card) and routed it from `SKILL.md` and `references/blueprints/INDEX.md`.
- **Godot 4.8 & I18n updates:** added `CanvasItem` Game-view manipulation (`GH-122510`), 2D Information & Frame Time panels (`GH-122848`), `ScenePaint2DEditor` API (`GH-119052`), `OS.RenderingDriver` deprecation (`GH-121465`), and inspector deprecation warnings (`GH-121364`) to `SKILL.md`; added I18n (`tr()`, `TranslationServer`, placeholder formatting, +30% expansion testing) to `references/ui.md`; added 1-line `AGENTS.md`/`CLAUDE.md`/`GEMINI.md` onboarding snippet to `README.md`.
- **Validator expanded:** `tests/validate-docs.mjs` now checks `.github/workflows/ci.yml`, every `references/*.md` topic guide, and `INDEX.md` coverage of every pattern file.

### 2.7 — 2026-12-27
- **Wave 2 & Wave 3 blueprints (10 added — 15 total):** `tower-defense`, `run-and-gun-boss-rush`, `metroidvania` (reuses `precision-mobility`), `fps-arena-3d`, `brick-breaker`, `one-button-flyer`, `rts-vertical-slice`, `voxel-sandbox-3d`, `falling-block-puzzle` (with IP/trade-dress note), and `paddle-duel`.
- **Verification & benchmarking:** added `tests/validate-docs.mjs` (validates frontmatter, companions, sections, line budgets, `INDEX.md` coverage, and links) and `tests/eval-suite.md` (standardized A/B evaluation matrix and rubric).

### 2.6 — 2026-12-27
- **Shared patterns (`references/patterns/`):** added 7 lean cross-game modules (`game-shell`, `grid-logic`, `combat-and-damage`, `spawning-and-difficulty`, `precision-mobility`, `pathfinding-and-navigation`, `procedural-chunk-worlds`).
- **Blueprint router & MVP batch (`references/blueprints/`):** added `INDEX.md` (with IP hygiene / non-affiliation notice and neutral slugs) plus the first 5 MVP blueprints: `snake`, `platformer-2d`, `horde-survival`, `endless-runner-3d`, and `chess` (with canonical perft test vectors).

### 2.5 — 2026-12-27
- **Bundled `godot-mcp/` runtime bridge fixes (verified live on Godot 4.8-stable):**
  - `runtime_bridge.gd`: registered a `Mutex`-guarded `Logger` via `OS.add_logger()` (4.5+) so `game_get_logs` captures `push_error`, `push_warning`, script/shader errors, and messages with monotonic `cursor`/`nextCursor`, `dropped`, and `missed` fields; switched `game_inject_input` to `Input.parse_input_event(InputEventAction)` so `_input()`/`_unhandled_input()` and polling both fire (with explicit error on unknown actions); set `ignore_time_scale = true` on `action_tap` timer so hitstop never leaves actions stuck; exposed `timeScale` in `game_get_state`.
  - `bridge-tools.mjs`: `bridge_install` and `bridge_uninstall` now preserve existing entries in `[editor_plugins] enabled`; added optional `userArgs` array to `project_run` (appended after `--` for `OS.get_cmdline_user_args()`).
  - Updated `godot-mcp/tests/mcp-server.test.mjs` with plugin-preservation coverage (10/10 passing).
- **Docs & packaging:** fixed `game_eval` single-expression example and `project_run` vs `run_project` distinction in `SKILL.md` and `references/godot-mcp-tools.md`; updated `SKILL.md` frontmatter (`description` + `Codex` in `compatibility`) and added `references/blueprints/INDEX.md` router row; replaced stale absolute path in `godot-mcp/README.md`; compressed the two root JPEG banners (~3.35 MB → ~417 KB, ~88% smaller).

### 2.4 — 2026-12-19
- **Code recipe fixes:** frame-rate-independent deceleration (`* delta` with `move_toward`) in the 2D and 3D controllers; spawning and one-shot SFX now parent nodes *before* assigning `global_position`; `Area2D` hitbox damage read dynamically with an invulnerability guard and post-`await` validity checks; threaded scene loading is a guarded state machine that handles `THREAD_LOAD_FAILED` / `THREAD_LOAD_INVALID_RESOURCE`; `HTTPRequest` connects once instead of leaking a one-shot connection when `request()` fails; `AnimationTree.active` and physics callback mode made explicit; `animation_finished` snippets verify which animation ended; audio bus volume handles unknown buses and `-inf` dB; music crossfades cancel overlapping tweens; hit-flash usage notes the HDR 2D requirement and shared-material behavior; outline shader notes the transparent-padding requirement; focus neighbor recipe uses `get_path_to()`.
- **Godot 4.5–4.8 accuracy:** added 4.5 to the version table; corrected 2D Scene Painter to "introduced in 4.7, improved in 4.8"; expanded 4.8 notes (theme sound items with `GUI Theme Bus` routing, texture mip streaming, Android SDK manager, `resize_font_to_fit`, `SpinBox.format`, `ui_toggle_fullscreen`, Balloon auto-focus strategy, unfocused joypad handling, `inference_on_variant` as error, inner-class inheritance restriction, `foldingRange` LSP removal) and linked the official upgrade guide; corrected `AudioStreamRandomizer` semantics, `max_polyphony` (4.3+), and migration table entries.
- **Text scene format:** `load_steps` documented as deprecated since 4.6 (not written in new files; formula kept for files saved by 4.5 and earlier); `.uid` sidecars scoped to scripts and shaders; node `unique_id` attribute noted; minimal 4.8 `.tscn` example and headless `--import` / `--check-only --script` verification commands added.
- **MCP ecosystem refresh:** corrected tool counts and architecture for `tugcantopaloglu/godot-mcp` (170 tools, compact mode, validation/LSP/tests/editor bridge, env vars, Windows `npx` workaround, per-run bridge port) and `IvanMurzak/Godot-MCP` (RQL toolset, `godot-cli`, .NET editor requirement, cloud/local relay, no open port).
- **Packaging:** `license: MIT` added to `SKILL.md` frontmatter; README MCP setup options, highlights, and repository tree updated.

### 2.3 — 2026-12-19
- Godot 4.6–4.8 update (Trail3D, Control UI sounds, doc-comment admonitions, symbol renaming, Web Audio/Web editor fixes, .NET 10 minimum, LSP changes) and reference bug fixes.
