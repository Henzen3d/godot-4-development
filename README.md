# Godot 4.x Development Skill & Knowledge Base 🚀

A production-grade **Godot Engine 4.x (4.3–4.8)** Agent Skill, **15 game blueprints**, and zero-dependency **65-tool MCP server** (`EditorPlugin` + live `Runtime Bridge`) for AI coding agents (**Claude Code, Codex, Cursor, Antigravity IDE, Hermes Agent, GPT**) and human developers.

<p align="center">
  <a href="https://github.com/Henzen3d/godot-4-development/actions/workflows/ci.yml"><img src="https://github.com/Henzen3d/godot-4-development/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Henzen3d/godot-4-development/releases"><img src="https://img.shields.io/github/v/release/Henzen3d/godot-4-development" alt="Release"></a>
  <img src="https://img.shields.io/badge/Godot-4.3%E2%80%934.8-478CBF?logo=godotengine&logoColor=white" alt="Godot 4.3–4.8">
  <img src="https://img.shields.io/badge/blueprints-15%20%2B%208%20patterns-2ea44f" alt="15 Blueprints + 8 Patterns">
  <img src="https://img.shields.io/badge/MCP%20tools-65%20(zero--dep)-blueviolet" alt="65 MCP Tools">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
</p>

<p align="center">
  <img src="Character_jumping_into_game_engine_202608161833.jpeg" alt="Godot 4 AI Game Development" width="100%">
</p>

---

## ⚡ Quick Start (10 Seconds)

Clone the repository and copy `SKILL.md`, `LICENSE`, and `references/` into your agent's skills directory (e.g., `~/.claude/skills/godot-4-development/`, `~/.codex/skills/`, `~/.cursor/skills/`, `~/.agents/skills/`):

```bash
git clone https://github.com/Henzen3d/godot-4-development.git
```

Then add this **one-liner** to your Godot project's `AGENTS.md` (`CLAUDE.md` for Claude Code, `GEMINI.md` for Gemini CLI) so the skill triggers automatically:

```text
For any Godot 4 task, load the `godot-4-development` skill first (and `references/blueprints/INDEX.md` when building a complete game).
```

> Want autonomous editor actions, screenshots, log capture, and input injection? Jump to [Connecting Godot MCP Servers](#-connecting-godot-mcp-servers-optional) — **zero `npm install` and no `.NET` SDK required**.

---

## ✅ Engine-Verified Hardening (Godot 4.8-stable)

Instead of generic tutorials, critical subsystems in this repository are **tested directly against Godot 4.8-stable** to catch real AI failure modes:

| Component | Real Bug Caught & Verified | Fix Shipped |
|---|---|---|
| **Bundled `runtime_bridge.gd`** | `game_get_logs` missed runtime errors; `Input.action_press()` skipped `_unhandled_input()`; `action_tap` froze during hitstop (`time_scale = 0`) | `Mutex`-guarded `Logger` (`OS.add_logger()` 4.5+), monotonic cursor + `dropped`/`missed`, `InputEventAction` dispatch, `ignore_time_scale = true` timer |
| **`testing-and-ci.md` Runner** | Bare `assert()` / `SCRIPT ERROR` and `--quit-after` still exit `0` in Godot `--headless`, hiding broken CI runs | Return-`true` sentinel + failing watchdog (`quit(1)`) + log error scan |
| **`voxel-sandbox-3d.md`** | OpenGL CCW winding produced **inside-out** cubes; `vertex_color_use_as_albedo` defaults `false`; `int()` broke negative DDA coords | Verified `CLOCKWISE` front-face winding (`BoxMesh`, `dot = -1.0`), feet-origin inset AABB, `create_trimesh_shape()`, `floori()` / `INF` DDA guards |
| **`tower-defense.md` & Nav** | Side-pocket enemy trapping passed `spawn → goal` check; `bake_navigation_mesh(false)` returned empty paths after 4 frames | Unique active-enemy-cell path check; verified `NavigationServer3D` runtime bake (`PARSED_GEOMETRY_STATIC_COLLIDERS` + `map_get_iteration_id() != 0`) |
| **`fps-arena-3d.md`** | Hitscan skipped `Area3D` hurtboxes (`collide_with_areas = false`); enemy i-frames dropped 7 of 8 shotgun pellets | Explicit `collide_with_areas = true` (Layer 3 excluded), no enemy i-frames, no gun `time_scale` hitstop |
| **`chess.md` & `rts-vertical-slice.md`** | Start-pos perft missed EP pin/underpromotion/rook-capture; AI pop deadlock at `4` cap; `var w := economies[0]["wood"]` parse error in 4.8 | Mandatory Pos 3–5 perft + mate-on-100th-half-move; House-first AI + pop reservation; typed `TeamEconomy`; `AStarGrid2D` traps |
| **`snake.md` ("Cozy Orchard")** | Double-tap 180° reversal, wrap-seam lerp streaks, solo-bonus softlock | FIFO turn queue, seam-safe smooth tubular `_stroke` rendering, food-tracking pupils, anticipation mouth, diamond bonus countdown ring |

---

## 🎯 Overview & Key Highlights

- **Typed GDScript 2.0**: Static typing, annotations (`@export`, `@onready`, `@rpc`), Callables, and Lambdas.
- **Node & Scene Architecture**: Composition over inheritance, lifecycle management, and "Call Down, Signal Up" design.
- **2D/3D Physics**: Modern `CharacterBody2D` / `CharacterBody3D` controllers, raycasting, and collision layers (Jolt Physics default in editor-created 4.6+ projects).
- **Modular UI, Audio, Animation & Shaders**: Responsive containers, 4.8 theme sound items, I18n (`tr()`, `TranslationServer`), `AnimationTree`, `Trail3D`, `AudioStreamRandomizer`, and `canvas_item`/`spatial` shaders.
- **15 Game Blueprints & 8 Shared Patterns (v2.6–v2.10)**: `references/blueprints/INDEX.md` covers **Snake, Classic & Ninja Platformers, Run-and-Gun Boss Rush, Metroidvania, Horde Survival, Chess, Tower Defense, 2D RTS Vertical Slice, 3D Endless Runner, 3D FPS Arena, 3D Voxel Sandbox, Brick Breaker, One-Button Flyer, Falling-Block Puzzle, and Paddle Duel** — plus `game-loop-workflow.md` for open-ended original game ideas.
- **Headless Testing, CI, Export & Starter Assets (v2.8–v2.9)**: Exit-code-safe `SceneTree` runner, Web COOP/COEP & Android 4.8 export guide, curated MIT addons (`references/ecosystem-addons.md`), two-tier procedural + CC0 starter asset strategy (`references/assets-starter-kit.md`), and GitHub Actions CI.
- **Zero-Dependency Godot 4.8 MCP (`godot-mcp/`)**: **65 tools** in `full` or token-saving `compact` mode (`godot_catalog` + `godot_call`), plus compatibility notes for `tugcantopaloglu/godot-mcp` and `IvanMurzak/Godot-MCP`.

### 🧭 Version Coverage

| Version | Key Additions & Notes |
|---|---|
| **4.3+** | `get_gravity()`, `TileMapLayer`, physics interpolation, `AudioStreamPlayer.max_polyphony` |
| **4.4+** | Typed `Dictionary[K, V]`, `.uid` sidecars for scripts/shaders |
| **4.5+** | AccessKit screen reader (experimental), `abstract`/variadic GDScript, `Logger` (`OS.add_logger()`), stencil buffer, shader baker |
| **4.6+** | Jolt Physics default for new editor-created 3D projects, modular `SkeletonModifier3D` IK, `load_steps` deprecated |
| **4.7+** | Native HDR output, 2D Scene Painter |
| **4.8** | `Trail3D`, UI theme sounds, Game-view `CanvasItem` editing, 2D Frame Time panel, `ScenePaint2DEditor` API, `resize_font_to_fit`, `SpinBox.format`, `ui_toggle_fullscreen`, Android SDK manager, `.NET 10+`, `inference_on_variant` error by default |

---

## 📂 Repository Structure

```text
├── .github/workflows/ci.yml      # Automated doc validator & godot-mcp unit test CI
├── SKILL.md                      # Main router and operational manual for AI agents
├── MANIFEST.md                   # Bundle manifest, MCP compatibility, and changelog
├── CONTRIBUTING.md               # Contribution & validation guidelines
├── README.md                     # Repository overview and setup instructions
├── LICENSE                       # MIT License
├── godot-mcp/                    # Bundled zero-dependency Godot 4.8 MCP server + GDScript addon
│   ├── src/                      # Node.js 20+ MCP stdio server (65 tools, full & compact modes)
│   ├── addons/godot_mcp_bridge/  # Pure GDScript EditorPlugin (6550) & Runtime Bridge (9090)
│   ├── examples/                 # Ready-to-use client MCP configs (full & compact)
│   └── tests/                    # Automated Node.js test suite (10 tests)
├── references/                   # Detailed on-demand topic guides (14 guides)
│   ├── gdscript-4.x.md           # GDScript 2.0 best practices and modern syntax
│   ├── scenes-and-nodes.md       # SceneTree, node hierarchy, spawning, and event buses
│   ├── tscn-and-project-files.md # Safe .tscn, .tres, .uid, and project.godot editing
│   ├── physics-2d-3d.md          # 2D & 3D character movement, hitboxes, and physics
│   ├── ui.md                     # Responsive UI, controls, themes, focus, UI sounds, and I18n
│   ├── animation.md              # AnimationTree, state machines, tweens, and Trail3D
│   ├── audio.md                  # Sound effects, buses, randomizers, and music crossfades
│   ├── shaders.md                # Shader uniforms, screen textures, and 2D/3D effects
│   ├── networking.md             # High-level multiplayer, RPCs, and HTTP
│   ├── testing-and-ci.md         # Exit-code-safe headless runner, smoke tests, and CI
│   ├── export-and-release.md     # Pre-export hygiene, CLI export, Web COOP/COEP, Android 4.8
│   ├── ecosystem-addons.md       # Curated MIT Godot 4 addons (zero-dependency first)
│   ├── assets-starter-kit.md     # Procedural props + CC0 asset guide + .glb drop-in contract
│   ├── godot-mcp-tools.md        # MCP ecosystem, tool discovery, and autonomous operations
│   ├── patterns/                 # 8 reusable cross-game mechanics & workflow modules
│   └── blueprints/               # INDEX.md router + 15 vertical-slice game blueprints
└── tests/
    ├── validate-docs.mjs         # Frontmatter, link, companion & section contract checker
    └── eval-suite.md             # Standardized A/B benchmark prompts & scoring rubric
```

---

## 🔌 Connecting Godot MCP Servers (Optional)

### Option 0 (Bundled): `godot-mcp/` (Zero-dependency Node.js 20+ + pure GDScript 2.0 addon)
Designed for **Godot 4.8 standard (GDScript)** — no `.NET` SDK and no `npm install` required. Exposes **65 operations** across project/`InputMap`/autoload management, UID-preserving file rename, symbol rename, `gdscript_lsp`, `lookup_godot_api` (`ClassDB`), `capture_movie`, `.tscn`/`.tres`/signal editing, physics/audio/shader/UI theme/animation scaffolding, headless validation/diagnostics/testing/export, an undoable **EditorPlugin** (`127.0.0.1:6550`), and a live **Runtime Bridge** (`127.0.0.1:9090`, Godot 4.5+ for `Logger` error capture).

```json
{
  "mcpServers": {
    "godot-4-8": {
      "command": "node",
      "args": ["/path/to/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

- Use `"GODOT_MCP_TOOL_MODE": "full"` to expose all 65 tools directly, or `"compact"` for `godot_catalog` + `godot_call`.
- Call `bridge_install` with your game's `projectPath` to copy and enable `addons/godot_mcp_bridge/` (preserves existing enabled plugins).
- See [godot-mcp/README.md](godot-mcp/README.md) for the full tool catalog and client configs.

### Option A: `tugcantopaloglu/godot-mcp` (Node.js — headless tooling, diagnostics & runtime bridge)
Requires Node.js and Godot 4.4+:
```json
{
  "mcpServers": {
    "godot": {
      "command": "npx",
      "args": ["--yes", "@tugcantopaloglu/godot-mcp@latest"],
      "env": {
        "GODOT_PATH": "/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

- Restrict project roots with `"GODOT_MCP_ALLOWED_DIRS"`. On Windows, if your client cannot spawn `npx`, use `"command": "cmd.exe"` with `"args": ["/d", "/c", "npx", "--yes", "@tugcantopaloglu/godot-mcp@latest"]`.
- `run_project` temporarily installs the runtime bridge on a per-run loopback port; TCP `127.0.0.1:9090` is used only when `McpInteractionServer` is registered manually as an autoload.

### Option B: `IvanMurzak/Godot-MCP` (C# editor addon + `godot-cli`, Asset Library #5245)
Requires the **.NET** build of Godot 4.3+, the .NET SDK, and Node.js 22.14+ for the optional CLI. GDScript projects work too with a one-time C# solution:

```bash
npm install -g godot-cli
godot-cli install-plugin ./MyGodotProject
godot-cli login                                     # cloud mode (ai-game.dev relay)
godot-cli setup-mcp claude-code ./MyGodotProject
godot-cli open ./MyGodotProject
```

For a local relay, skip `login` and use `--mode Custom`. The addon opens no port and exposes RQL-based tools (`rql-query`, `rql-mutate`, `rql-schema`, `script-*`, `screenshot-*`, `game-run`).

> [!NOTE]
> The skill works **with or without** an MCP server. If no MCP server is active, the agent falls back to surgical file editing and `godot --headless` CLI commands.

<p align="center">
  <img src="Robot_building_game_level_2K_202608161836.jpeg" alt="AI Agent Building Godot Game Level" width="100%">
</p>

---

## 🤝 Contributing

Contributions, blueprint audits, and empirical Godot 4.x test reports are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for validation commands and blueprint conventions.

## 📄 License & Attribution Notice

Distributed under the [MIT License](LICENSE).

Any commercial game titles mentioned in `references/blueprints/INDEX.md` or blueprint prose are referenced strictly as descriptive mechanical comparisons for routing and design clarity. This repository is not affiliated with, endorsed by, or sponsored by any third-party publisher or trademark holder; all third-party trademarks belong to their respective owners. The MIT license applies solely to this repository's documentation and code, not to third-party marks or assets.
