# Godot 4.x Development Skill & Knowledge Base 🚀

A comprehensive, production-grade Godot Engine 4.x development skill and reference manual tailored for AI coding agents (Claude Code, Antigravity IDE, Cursor, Codex, Hermes Agent, GPT) and human developers.

<p align="center">
  <img src="Character_jumping_into_game_engine_202608161833.jpeg" alt="Godot 4 AI Game Development" width="100%">
</p>

---

## 🎯 Overview

This repository provides structured guidelines, GDScript 2.0 idiom patterns, and modular reference sheets designed to give AI agents deep context on Godot 4.x game development without hallucinations or legacy Godot 3.x patterns.

### 🌟 Key Highlights

- **Typed GDScript 2.0**: Static typing, annotations (`@export`, `@onready`, `@rpc`), Callables, and Lambdas.
- **Node & Scene Architecture**: Composition over inheritance, lifecycle management, and "Call Down, Signal Up" design.
- **2D/3D Physics**: Modern `CharacterBody2D` / `CharacterBody3D` controllers, raycasting, and collision layers (Jolt Physics default on 4.6+).
- **Modular UI & Containers**: Responsive layouts, anchor presets, themes, focus navigation, and 4.8 theme sound items.
- **Animation & State Machines**: `AnimationPlayer`, `AnimationTree` (StateMachine/BlendTree), `Tween` recipes, and 4.8 `Trail3D`.
- **Audio & Buses**: Sound buses, `AudioStreamRandomizer`, native polyphony, and pooled one-shot SFX.
- **Shaders**: 2D (`canvas_item`) and 3D (`spatial`) shaders, screen reading, instance uniforms, and production effects.
- **High-Level Multiplayer**: RPC annotations, scene replication, multiplayer spawners/synchronizers, and HTTP APIs.
- **Game Blueprints & Shared Patterns (v2.6–v2.8)**: 8 reusable cross-game mechanics modules (`references/patterns/`, including `game-loop-workflow.md` for open-ended original game prompts) and **15 vertical-slice game blueprints** (`references/blueprints/INDEX.md`) covering Snake, Classic & Ninja Platformers, Run-and-Gun Boss Rush, Metroidvania, Horde Survival, Chess (with perft vectors), Tower Defense, RTS vertical slice, 3D Endless Runner, 3D FPS Arena, 3D Voxel Sandbox, Brick Breaker, One-Button Flyer, Falling-Block Puzzle, and Paddle Duel — each with explicit scope contracts, LLM trap tables, zero-asset boot, clean-restart hygiene, `.glb` upgrade paths, and playtest scenarios.
- **Headless Testing, CI & Export Guides (v2.8)**: Exit-code-safe `SceneTree` test runner, headless smoke/soak recipes, Web COOP/COEP & Android 4.8 export guide, curated MIT addons table (`references/ecosystem-addons.md`), UI I18n (`tr()`, `TranslationServer`), and GitHub Actions CI (`.github/workflows/ci.yml`).
- **Godot MCP Integration**: Includes a bundled zero-dependency **Godot 4.8 MCP server + GDScript EditorPlugin & Runtime Bridge** (`godot-mcp/`, 65 tools, `full`/`compact` mode, live `Logger` error capture, `InputEventAction` injection, `userArgs`) and also supports external MCP servers (`tugcantopaloglu/godot-mcp`, `IvanMurzak/Godot-MCP`).

### 🧭 Version Coverage

Recipes are current through **Godot 4.8** (spot-checked against a Godot 4.8 stable install) and include version-gated notes from 4.3 onward:

- **4.3+** — `get_gravity()`, `TileMapLayer`, physics interpolation, `AudioStreamPlayer.max_polyphony`
- **4.4+** — typed `Dictionary[K, V]`, `.uid` sidecars for scripts/shaders
- **4.5+** — screen reader support (AccessKit, experimental), `abstract`/variadic GDScript, stencil buffer, visionOS export
- **4.6+** — Jolt Physics default for new 3D projects, reworked 3D IK, modern editor theme & floatable docks, `load_steps` deprecated in text scenes
- **4.7+** — native HDR output, 2D Scene Painter
- **4.8** — `Trail3D`, UI theme sounds (`pressed_sound`, `hover_sound`, `focus_sound`, …), doc-comment admonitions, project-wide symbol renaming (experimental), texture mip streaming, Android SDK manager, built-in fullscreen toggle, `.NET 10+` requirement

---

## 📂 Repository Structure

```
├── .github/workflows/ci.yml     # Automated doc validator & godot-mcp unit test CI
├── SKILL.md                     # Main router and operational manual for AI agents
├── MANIFEST.md                  # Bundle manifest, MCP compatibility, and changelog
├── README.md                    # Repository overview and setup instructions
├── LICENSE                      # MIT License
├── godot-mcp/                   # Bundled zero-dependency Godot 4.8 MCP server + GDScript addon
│   ├── src/                     # Node.js 20+ MCP stdio server (65 tools, full & compact modes)
│   ├── addons/godot_mcp_bridge/ # Pure GDScript EditorPlugin (6550) & Runtime Bridge (9090)
│   ├── examples/                # Ready-to-use client MCP configs (full & compact)
│   └── tests/                   # Automated Node.js test suite
├── references/                  # Detailed on-demand topic guides
    ├── gdscript-4.x.md          # GDScript 2.0 best practices and modern syntax
    ├── scenes-and-nodes.md      # SceneTree, node hierarchy, spawning, and event buses
    ├── tscn-and-project-files.md # Safe .tscn, .tres, .uid, and project.godot editing
    ├── physics-2d-3d.md         # 2D & 3D character movement, hitboxes, and physics
    ├── ui.md                    # Responsive UI, controls, themes, focus, UI sounds, and I18n
    ├── animation.md             # AnimationTree, state machines, tweens, and Trail3D
    ├── audio.md                 # Sound effects, buses, randomizers, and music crossfades
    ├── shaders.md               # Shader uniforms, screen textures, and 2D/3D effects
    ├── networking.md            # High-level multiplayer, RPCs, and HTTP
    ├── testing-and-ci.md        # Exit-code-safe headless runner, smoke tests, and CI
    ├── export-and-release.md    # Pre-export hygiene, CLI export, Web COOP/COEP, Android 4.8
    ├── ecosystem-addons.md      # Curated MIT Godot 4 addons (zero-dependency first)
    ├── assets-starter-kit.md    # Procedural props + CC0 asset guide + .glb drop-in contract
    ├── godot-mcp-tools.md       # MCP ecosystem, tool discovery, and autonomous operations
    ├── patterns/                # 8 reusable cross-game mechanics & workflow modules
    └── blueprints/              # INDEX.md router + 15 vertical-slice game blueprints
└── tests/
    ├── validate-docs.mjs        # Frontmatter, link, companion & section contract checker
    └── eval-suite.md            # Standardized A/B benchmark prompts & scoring rubric
```

---

## 🤖 How to Use with AI Agents

### Standalone Skill (Zero Setup Required)
You can use this skill immediately with **Antigravity IDE, Claude Code, Cursor, Codex, Hermes Agent, or ChatGPT** simply by adding this repository or `SKILL.md` to your agent's knowledge/skills directory. The agent will read rules and on-demand references to generate precise, error-free Godot 4 code.

To make your agent trigger this skill automatically on every Godot task, add this one-liner to your project's `AGENTS.md` (`CLAUDE.md` for Claude Code, `GEMINI.md` for Gemini CLI):

```text
For any Godot 4 task, load the `godot-4-development` skill first (and `references/blueprints/INDEX.md` when building a complete game).
```

---

## 🔌 Connecting Godot MCP Servers (Optional)

To grant your AI agent **hands-on editor automation and runtime inspection superpowers**, you can use the **bundled MCP server** included in this repository or connect an external Godot MCP server:

### Option 0 (Bundled): `godot-mcp/` (Zero-dependency Node.js 20+ + pure GDScript 2.0 addon)
Designed for **Godot 4.8 standard (GDScript)** — no `.NET` SDK and no `npm install` required. Exposes **65 operations** across project/`InputMap`/autoload management, UID-preserving file rename, symbol rename, `gdscript_lsp`, `lookup_godot_api` (`ClassDB`), `capture_movie`, `.tscn`/`.tres`/signal editing, physics/audio/shader/UI theme/animation scaffolding, headless validation/diagnostics/testing/export, an undoable **EditorPlugin** (`127.0.0.1:6550`), and a live **Runtime Bridge** (`127.0.0.1:9090`).

```json
{
  "mcpServers": {
    "godot-4-8": {
      "command": "node",
      "args": ["/path/to/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "full"
      }
    }
  }
}
```

- Set `"GODOT_MCP_TOOL_MODE": "compact"` to expose only `godot_catalog` and `godot_call`.
- Call `bridge_install` with your game's `projectPath` to copy and enable `addons/godot_mcp_bridge/`.
- See [godot-mcp/README.md](godot-mcp/README.md) for the full tool catalog and client configs.

### Option A: `tugcantopaloglu/godot-mcp` (Node.js — headless tooling, diagnostics & runtime bridge)
Requires Node.js and Godot 4.4+. Add to your `mcp_config.json` or client settings:
```json
{
  "mcpServers": {
    "godot": {
      "command": "npx",
      "args": ["--yes", "@tugcantopaloglu/godot-mcp@latest"],
      "env": {
        "GODOT_PATH": "/path/to/godot"
      }
    }
  }
}
```

- **Small-context clients:** add `"GODOT_MCP_TOOL_MODE": "compact"` to `env` to advertise just two tools (`godot_catalog` and `godot_call`, ~170 tokens) instead of the full 170-tool list (~25,000 tokens). Every operation stays available.
- **Restrict project roots:** add `"GODOT_MCP_ALLOWED_DIRS": "D:/Projects"` (separate multiple roots with `;` or `,` on Windows, `:` or `,` elsewhere).
- **Windows:** if your client cannot spawn `npx`, use `"command": "cmd.exe"` with `"args": ["/d", "/c", "npx", "--yes", "@tugcantopaloglu/godot-mcp@latest"]`.
- `run_project` temporarily installs the runtime bridge on a per-run loopback port; TCP `127.0.0.1:9090` is only used when you register `McpInteractionServer` manually as an autoload.

### Option B: `IvanMurzak/Godot-MCP` (C# editor addon + `godot-cli`, Asset Library #5245)
Requires the **.NET** build of the Godot 4.3+ editor, the .NET SDK, and Node.js 22.14+ for the optional CLI. GDScript projects work too — the project just needs a one-time C# solution that the addon compiles into.

```bash
npm install -g godot-cli
godot-cli install-plugin ./MyGodotProject           # adds the addon, NuGet references, and enables it
godot-cli login                                     # cloud mode (ai-game.dev relay)
godot-cli setup-mcp claude-code ./MyGodotProject    # writes the agent's MCP config
godot-cli open ./MyGodotProject
```

For a fully local setup, skip `login` and use the CLI's `--mode Custom` flow (`godot-cli open <project> --mode Custom`, then `godot-cli setup-mcp <agent> <project> --url http://localhost:<port>`).

The addon opens no port: it connects out to the hosted `ai-game.dev` relay (default) or to a local GameDev-MCP-Server, and exposes RQL-based tools (`rql-query`, `rql-mutate`, `rql-schema`, `script-*`, `screenshot-*`, `game-run`). You can also install **Godot-MCP** from the editor's **AssetLib** tab; in that case add the NuGet references listed in its install docs before building.

> [!NOTE]
> The skill is designed to work **both with or without** an MCP server. If no MCP server is present, the agent automatically falls back to surgical file editing and CLI commands.

<p align="center">
  <img src="Robot_building_game_level_2K_202608161836.jpeg" alt="AI Agent Building Godot Game Level" width="100%">
</p>

---

## 📄 License & Attribution Notice

Distributed under the [MIT License](LICENSE).

Any commercial game titles mentioned in `references/blueprints/INDEX.md` or blueprint prose are referenced strictly as descriptive mechanical comparisons for routing and design clarity. This repository is not affiliated with, endorsed by, or sponsored by any third-party publisher or trademark holder; all third-party trademarks belong to their respective owners. The MIT license applies solely to this repository's documentation and code, not to third-party marks or assets.
