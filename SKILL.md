---
name: godot-4-development
description: "Build, debug, and test Godot Engine 4.x games (4.3–4.8, GDScript 2.0) with AI coding agents. Use whenever the user wants to make a game in Godot, works with .gd/.tscn/.tres/project.godot files, or asks for Godot MCP automation. Includes 15 game blueprints (snake, platformer, boss rush, metroidvania, horde survival, chess, tower defense, RTS, endless runner 3D, FPS arena, voxel sandbox, brick breaker, one-button flyer, falling-block puzzle, paddle duel), 8 reusable patterns, engine guides (physics, UI/I18n, animation, audio, shaders, networking, testing/CI, export), and a zero-dependency 65-tool Godot MCP server."
compatibility: "AI coding agents (Claude Code, Codex, Cursor, Antigravity, Gemini CLI, VS Code Copilot, Hermes) + Godot 4.x (blueprints 4.3+, MCP runtime bridge 4.5+, tested on 4.8-stable)."
license: MIT
metadata:
  author: Henzen3d
  version: "2.11.0"
  repository: https://github.com/Henzen3d/godot-4-development
---

# Godot 4.x Development

## Mission

Do not be just a GDScript generator. Be a verifiable Godot operator:

**understand → inspect → plan → modify → execute → observe → fix → validate**

Treat the engine as a coherent system of **Nodes + Scenes + SceneTree + Signals + Resources**, and MCP as a control and observation layer over the actual project state.

---

## Golden Rules

1. **Discover the Real Version**: Identify the exact Godot version (4.0–4.8) before depending on version-specific APIs (e.g., `get_gravity()` and physics interpolation in 4.3+, typed dictionaries and `.uid` files in 4.4+).
2. **Inspect Before Editing**: Read existing scene files (`.tscn`), scripts (`.gd`), resources (`.tres`), and `project.godot` before proposing changes.
3. **Zero Hallucination**: Never invent classes, methods, properties, signals, nodes, or MCP tools that do not exist in the current version.
4. **No Legacy Code**: Do not mix Godot 3.x patterns with 4.x (avoid `yield`, `KinematicBody`, string-based signal connections, `onready` without `@`, etc.).
5. **Composition Over Inheritance**: Prefer scene composition and reusable nodes over deep inheritance hierarchies.
6. **"Call Down, Signal Up"**: Parent nodes call methods and set properties on child nodes; child nodes emit signals to notify parents and external systems.
7. **Consistent InputMap**: Always use actions declared in the `InputMap` (via `Input.get_vector()`, `Input.is_action_just_pressed()`), never hardcoded physical keys in scripts.
8. **Minimal & Safe Edits**: Make the smallest coherent edit that solves the task. Avoid full file rewrites when targeted edits suffice.
9. **Filesystem Safety**: Validate paths relative to project (`res://`), prevent path traversal, and confirm before destructive operations.
10. **Runtime Validation**: For visual or physics bugs, use screenshots, debugger logs, and live `SceneTree` inspection.
11. **Clear Delivery Contract**: Clearly distinguish between:
    - **File Changed** (code written to disk);
    - **Statically Validated** (free of syntax and typing errors);
    - **Runtime Validated** (executed, input simulated, and behavior observed).
12. **Text-File Discipline**: Edit `.tscn`, `.tres`, and `project.godot` surgically, preserving resource IDs, UIDs, and unrelated sections (see `references/tscn-and-project-files.md`).

---

## Version Highlights (Godot 4.3 – 4.8)

| Version | Key Additions & Breaking Notes |
|---|---|
| **4.3+** | `get_gravity()` on physics bodies; `TileMapLayer` replaces deprecated `TileMap`; 2D/3D physics interpolation; `AudioStreamPlayer.max_polyphony`. |
| **4.4+** | Sidecar `.uid` files for scripts/shaders; typed `Array[T]` and `Dictionary[K, V]` syntax. |
| **4.5+** | Screen reader support (AccessKit, experimental) for `Control`/`Node`; GDScript `abstract` classes/methods and variadic arguments (`...args`); stencil buffer; shader baker; script backtracing; visionOS export; WebAssembly SIMD. |
| **4.6+** | **Jolt Physics** as default 3D physics engine for new projects; reworked modular 3D IK (`SkeletonModifier3D` family: `ChainIK3D`, `TwoBoneIK3D`, `FABRIK3D`, …); modern editor theme & floatable docks; `load_steps` deprecated in text scenes. |
| **4.7+** | Native HDR output across desktop/mobile/XR; 2D Scene Painter tool introduced (improved in 4.8). |
| **4.8** | Built-in `Trail3D` VFX node; UI **theme sound items** (`pressed_sound`, `hover_sound`, `focus_sound`, … on buttons, sliders, tabs, text fields, etc.); GDScript doc comment admonitions (`[note]`, `[warning]`, `[tip]`, `[important]`); experimental project-wide Symbol Renaming (`GH-117949`); Main Screens as Docks; `CanvasItem` manipulation in the Game view (`GH-122510`); 2D Information & Frame Time panels (`GH-122848`); `ScenePaint2DEditor` plugin API (`GH-119052`); texture mip-level streaming; Android SDK manager; `Label`/`RichTextLabel` `resize_font_to_fit`; `SpinBox.format` (`prefix`/`suffix` deprecated); inspector warnings on deprecated properties (`GH-121364`); built-in `ui_toggle_fullscreen` (Alt+Enter); scripting-exposed fuzzy search API; sturdier Web sample audio & Web Editor Debugger. **Breaking / Deprecated:** `.NET` builds require **.NET 10+**; `OS.RenderingDriver` deprecated (`GH-121465`); LSP `GDScriptTextDocument` removed `codeLens`, `colorPresentation`, `foldingRange`; GDScript disallows extending own inner classes; `inference_on_variant` (`:=` from a `Variant`) is an error by default. **New projects:** `Balloon` auto-focus strategy (`gui/common/auto_focus_strategy`), joypad ignored on unfocused windows, gyro auto-calibration. |

> Official upgrade checklists: [Upgrading to Godot 4.8](https://docs.godotengine.org/en/4.8/tutorials/migrating/upgrading_to_godot_4.8.html) (the docs also publish equivalent pages for 4.5–4.7).

---

## Skill Architecture

This `SKILL.md` acts as the central router. Load the corresponding reference file on demand:

| Document | Operational Focus |
|---|---|
| `references/gdscript-4.x.md` | GDScript 2.0, static typing, annotations (`@export`, `@onready`), Callables, lambdas, and Custom Resources. |
| `references/scenes-and-nodes.md` | SceneTree architecture, node lifecycle, unique scene nodes (`%Node`), Signal Bus, spawning, and threaded scene loading. |
| `references/tscn-and-project-files.md` | Safe text editing for `.tscn`, `.tres`, `.uid` files, `project.godot`, `InputMap`, and standard folder layout. |
| `references/physics-2d-3d.md` | `CharacterBody2D/3D`, `move_and_slide()`, collisions (layers/masks), raycasts, slopes, coyote time, and Navigation. |
| `references/ui.md` | `Control`, Containers, Anchor Presets, Size Flags, themes (`StyleBoxFlat`), accessibility, focus navigation, 4.8 theme sound items, and I18n (`tr()`, `TranslationServer`). |
| `references/animation.md` | `AnimationPlayer`, `AnimationTree` (StateMachine/BlendTree), SpriteFrames, `Tween` recipes, `Trail3D`, and 4.6+ IK. |
| `references/audio.md` | `AudioStreamPlayer`, buses, effects, `AudioStreamRandomizer`, polyphony, pooling, transitions, and 4.8 UI/Web audio notes. |
| `references/shaders.md` | CanvasItem (2D) and Spatial (3D), uniforms, instance uniforms, screen textures, damage flash, outlines, dissolve, and fresnel. |
| `references/networking.md` | `MultiplayerSynchronizer`, `MultiplayerSpawner`, `@rpc`, network authority, and `HTTPRequest`. |
| `references/testing-and-ci.md` | Headless test runners with real exit codes, smoke tests, soak checks, GUT/gdUnit4, and CI pipelines. |
| `references/export-and-release.md` | Pre-export hygiene, headless CLI export, Web COOP/COEP & audio pitfalls, Android 4.8, and ship checklists. |
| `references/ecosystem-addons.md` | Curated MIT Godot 4 addons (zero-dependency first; when to adopt GUT, LimboAI, Dialogue Manager, Phantom Camera, etc.). |
| `references/assets-starter-kit.md` | Two-tier starter asset strategy: zero-binary procedural props, curated 100% CC0 sources, and `.glb` `VisualRoot` drop-in contract. |
| `references/godot-mcp-tools.md` | MCP operational manual: ecosystem/versions, dynamic discovery, headless vs runtime bridge, safety, and playtesting. |
| `references/blueprints/INDEX.md` | **Game Blueprints router:** read this first when asked to build a complete game or recognizable genre archetype; load 1 blueprint + max 2–3 listed `references/patterns/` companions. For open-ended / original game prompts, load `references/patterns/game-loop-workflow.md`. |

---

## Standard Operational Flow

```mermaid
flowchart TD
    A[1. OBSERVE] --> B[2. PLAN]
    B --> C[3. IMPLEMENT]
    C --> D[4. VALIDATE]
    D --> E{Passed tests?}
    E -- No --> F[Diagnose & Fix]
    F --> C
    E -- Yes --> G[5. REPORT]
```

### 1. OBSERVE (Context Gathering)
- Identify Godot version and location of `project.godot`.
- Identify main scene (`application/run/main_scene`), autoloads, and `InputMap`.
- Inspect target scene, child nodes, attached scripts, and associated resources.
- Check current errors in console/debugger.
- Discover which MCP tools are active in the session.

### 2. PLAN (Strategy)
- Define the expected observable outcome (e.g., "Player jumps on 'jump' action and lands safely").
- Isolate nodes, files, and signals requiring modification.
- Ensure architecture respects single responsibility and separation of concerns.
- Choose validation strategy (static, headless, or runtime playtest).

### 3. IMPLEMENT (Precise Execution)
- Use the most suitable MCP tools (or surgical file editing).
- Follow GDScript 2.0 static typing guidelines.
- Maintain stylistic and naming consistency with the existing codebase.

### 4. VALIDATE (Quality Assurance)
- **Static Validation**: Verify syntax and typing integrity in GDScript.
- **Scene Validation**: Confirm nodes, shapes, and properties are properly configured in `.tscn`.
- **Runtime Validation**: Run scene/project, simulate inputs, and inspect logs and screenshots.

### 5. REPORT (Transparency)
- List modified files and nodes.
- Present collected evidence (logs, screenshots, test results).
- Report any limitations or pending manual tests.

---

## MCP Integration & Safety

The Godot MCP ecosystem has multiple active implementations with different architectures:

- **Bundled `godot-mcp/`** (zero-dependency Node.js 20+ + pure GDScript 2.0 addon for **Godot 4.8 standard**, no `.NET` required): 65 operations across project/`InputMap`/autoloads, UID-preserving rename, `gdscript_lsp`, `gdscript_rename_symbol`, `lookup_godot_api`, `capture_movie`, `.tscn`/`.tres`/signals (without deprecated `load_steps`), physics/audio/shader/UI theme (4.8 sounds)/animation helpers, typed GDScript 2.0 scaffolding, headless validation/diagnostics/tests/export, an undoable **EditorPlugin** (`127.0.0.1:6550`), and a **Runtime Bridge** (`127.0.0.1:9090`). Supports `GODOT_MCP_TOOL_MODE=compact` (`godot_catalog` + `godot_call`), `GODOT_PATH`, and `GODOT_MCP_ALLOWED_DIRS`. Install the addon into a project with `bridge_install` (see `godot-mcp/README.md`).
- **`tugcantopaloglu/godot-mcp`** (Node, fork of `Coding-Solo/godot-mcp`, requires Godot 4.4+): 170 tools spanning project, scene, node, script, resource, UI, audio, physics, input injection, and runtime bridge operations. Recent additions include `validate_script(s)`, `get_project_diagnostics`, `gdscript_lsp`, `lookup_godot_api`, `run_project_tests` (GUT/gdUnit4), `capture_movie`, CI pipeline management, and undoable edits in the open editor (`editor_bridge`, `editor_edit`). Set `GODOT_MCP_TOOL_MODE=compact` to expose only 2 tools (`godot_catalog`, `godot_call`, ~170 tokens instead of ~25k); `GODOT_PATH` and `GODOT_MCP_ALLOWED_DIRS` configure the binary and allowed roots. On Windows, if the client cannot spawn `npx`, use `cmd.exe` with `["/d", "/c", "npx", "--yes", "@tugcantopaloglu/godot-mcp@latest"]`.
- **`IvanMurzak/Godot-MCP`** (AssetLib #5245, Apache-2.0, C# addon + `godot-cli`): RQL-based tools (`rql-query`, `rql-mutate`, `rql-schema`, `script-*`, `screenshot-*`, `game-run`). Requires the **.NET** editor of Godot 4.3+ and the .NET SDK (project needs a C# solution, even for GDScript-only games). The addon connects out to ai-game.dev (cloud) or a local GameDev-MCP-Server and opens no port itself.

- **Dynamic Discovery**: Always query the tool schema of the active session before invoking commands.
- **Security Mitigation**: Ensure file paths remain within the project directory (see `GODOT_MCP_ALLOWED_DIRS`) and use atomic operations.
- **Runtime Bridge**:
  - Bundled `godot-mcp/`: install the addon via `bridge_install` and launch with `project_run` (supports `headless` and `userArgs` appended after `--`, e.g., `["--autostart", "--seed=42"]`). `McpRuntimeBridge` listens on `127.0.0.1:9090`, captures errors/warnings via Godot 4.5+ `Logger`, dispatches `InputEventAction` via `Input.parse_input_event()`, and evaluates single-expression GDScript via `Expression` (no `return`).
  - External `tugcantopaloglu/godot-mcp`: `run_project` temporarily installs the bridge on a per-run loopback port. `127.0.0.1:9090` applies only when `McpInteractionServer` is manually registered as an autoload.
  - If runtime commands (`game_eval`, live inspection) fail, verify the game is running and that the bridge connected.

---

## Game Architecture Pipeline

Treat game development as a complete, polished, and iterative loop:

`Game Loop → Player (Movement/Physics) → World/Obstacles → Interaction → UI/HUD → Audio/Feedback → Save/Progression`

Whenever implementing a new feature, validate:
1. **Where does it live in the SceneTree?** (Dedicated node with single responsibility).
2. **Which signal communicates the event?** (Decoupled UI and audio).
3. **Which Resource stores the data?** (Stats, settings, inventory).
4. **Which InputMap action triggers the mechanics?** (Keyboard and gamepad support).
5. **How does the player receive immediate feedback?** (Animation, sound, particles, camera shake).

---

## Completion Rule

A task is only finished when the expected state is verified at the required level. If the environment does not allow runtime execution, state explicitly: *"Implementation completed and statically verified; runtime execution pending manual verification by the user."*
