# Godot 4 Agent Skill & Zero-Dependency MCP Server

**For AI & developer-tooling teams:** zero-dependency Node.js MCP server (65 tools, compact discovery mode), loopback-only editor/runtime bridges, fail-closed auto-shared 128-bit auth token, protocol/path tests, and cross-OS CI (Ubuntu/Windows, Node 20/22).

**For game developers:** 15 game blueprints — from Snake to RTS — that tell Claude Code, Codex, Cursor, or Antigravity what to build, which traps to avoid, and how to test it. Standard GDScript — **no `npm install`, no `.NET` required.**

<p align="center">
  <a href="https://github.com/Henzen3d/godot-4-development/actions/workflows/ci.yml"><img src="https://github.com/Henzen3d/godot-4-development/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Henzen3d/godot-4-development/releases"><img src="https://img.shields.io/github/v/release/Henzen3d/godot-4-development" alt="Release"></a>
  <a href="https://www.npmjs.com/package/@henzen3d/godot-mcp"><img src="https://img.shields.io/npm/v/@henzen3d/godot-mcp?label=npm" alt="npm"></a>
  <img src="https://img.shields.io/badge/Godot-4.3%2B%20(tested%204.8)-478CBF?logo=godotengine&logoColor=white" alt="Godot 4.3+ (tested on 4.8)">
  <img src="https://img.shields.io/badge/blueprints-15%20%2B%208%20patterns-2ea44f" alt="15 Blueprints + 8 Patterns">
  <img src="https://img.shields.io/badge/MCP-zero--dep%20%7C%20GDScript-blueviolet" alt="Zero-Dependency Godot MCP">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License"></a>
</p>

<p align="center">
  <img src="Character_jumping_into_game_engine_202608161833.jpeg" alt="Godot 4 AI Game Development concept illustration" width="100%">
</p>

> **Compatibility:** blueprints target **Godot 4.3+** · runtime bridge `Logger` requires **4.5+** · MCP server tested on **Godot 4.8-stable** · works with **Claude Code, Codex, Cursor, Antigravity, Gemini CLI, VS Code Copilot, and Hermes**.

---

## ⚡ Install

### Claude Code (skill + MCP server, requires Node.js 20+)
```text
/plugin marketplace add Henzen3d/godot-4-development
/plugin install godot-4-development@henzen3d
```

### Codex, Cursor, Gemini CLI, Antigravity & Hermes (skill)
```bash
npx skills add Henzen3d/godot-4-development -g
```

<details>
<summary>Manual copy (macOS/Linux & Windows PowerShell)</summary>

**macOS/Linux:**
```bash
git clone https://github.com/Henzen3d/godot-4-development.git
mkdir -p ~/.claude/skills/godot-4-development
cp godot-4-development/SKILL.md godot-4-development/LICENSE ~/.claude/skills/godot-4-development/
cp -r godot-4-development/references ~/.claude/skills/godot-4-development/
```

**Windows (PowerShell):**
```powershell
git clone https://github.com/Henzen3d/godot-4-development.git
$dest = "$HOME\.claude\skills\godot-4-development"
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item godot-4-development\SKILL.md, godot-4-development\LICENSE, godot-4-development\references -Destination $dest -Recurse
```
*(Adjust the target folder to `~/.codex/skills/`, `~/.cursor/skills/`, `~/.agents/skills/`, or `~/.gemini/config/skills/` as needed.)*
</details>

To trigger automatically on every Godot task, add this one-liner to your project's `AGENTS.md` (`CLAUDE.md` for Claude Code, `GEMINI.md` for Gemini CLI):

```text
For any Godot 4 task, load the `godot-4-development` skill first (and `references/blueprints/INDEX.md` when building a complete game).
```

---

## 🎮 Try It

> *"Build a 2D Snake game in Godot 4.8 with wrap walls, bonus food, high score, pause, and restart. Zero external assets. Then run it and show me the logs."*

### 15 Game Blueprints ([browse `INDEX.md`](references/blueprints/INDEX.md))

- **2D Arcade & Puzzle:** [Snake](references/blueprints/snake.md) · [One-Button Flyer](references/blueprints/one-button-flyer.md) · [Brick Breaker](references/blueprints/brick-breaker.md) · [Paddle Duel](references/blueprints/paddle-duel.md) · [Falling-Block Puzzle](references/blueprints/falling-block-puzzle.md) · [Chess (perft-gated)](references/blueprints/chess.md)
- **Action & Platformers:** [Classic 2D Platformer](references/blueprints/platformer-2d.md) · [Run-and-Gun Boss Rush](references/blueprints/run-and-gun-boss-rush.md) · [Metroidvania](references/blueprints/metroidvania.md) · [Horde Survival](references/blueprints/horde-survival.md)
- **Strategy:** [Tower Defense](references/blueprints/tower-defense.md) · [2D RTS Vertical Slice](references/blueprints/rts-vertical-slice.md)
- **3D Benchmarks:** [3D Endless Runner](references/blueprints/endless-runner-3d.md) · [3D FPS Arena](references/blueprints/fps-arena-3d.md) · [3D Voxel Sandbox](references/blueprints/voxel-sandbox-3d.md)

For **open-ended or original game ideas**, the skill routes to [`game-loop-workflow.md`](references/patterns/game-loop-workflow.md) (one-round clarification → brief → iterative playtest passes → honest handover card).

---

## 🔌 Connecting Godot MCP (Optional)

The bundled [`godot-mcp/`](godot-mcp/README.md) server (**[PT-BR](godot-mcp/README.pt-BR.md)**) requires **zero `npm install` and no `.NET` SDK**, and exposes **65 tools** (`full` or token-saving `compact` mode: `godot_catalog` + `godot_call`), an undoable **EditorPlugin** (`127.0.0.1:6550`), and a debug-only **Runtime Bridge** (`127.0.0.1:9090`).

```bash
# Claude Code CLI (no clone needed)
claude mcp add godot -e GODOT_PATH="/absolute/path/to/godot" -e GODOT_MCP_TOOL_MODE=compact -- npx -y @henzen3d/godot-mcp
```

```json
{
  "mcpServers": {
    "godot": {
      "command": "npx",
      "args": ["-y", "@henzen3d/godot-mcp"],
      "env": {
        "GODOT_PATH": "/absolute/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

```toml
# Codex (~/.codex/config.toml)
[mcp_servers.godot]
command = "npx"
args = ["-y", "@henzen3d/godot-mcp"]
env = { GODOT_PATH = "/absolute/path/to/godot", GODOT_MCP_TOOL_MODE = "compact" }
```

- Copy-paste JSON templates (including Windows `console.exe` and VS Code `.vscode/mcp.json`): [`godot-mcp/examples/`](godot-mcp/examples/) and [`godot-mcp/README.md`](godot-mcp/README.md).
- Install the addon into a game with `bridge_install` (preserves existing plugins); remove before export with `bridge_uninstall`.
- Security hardening (loopback-only, debug-build-only runtime bridge, HTTP/non-JSON rejection, zero-config fail-closed 128-bit shared token (auto-managed file or `GODOT_MCP_TOKEN`), screenshot path checks): [`SECURITY.md`](SECURITY.md).
- Also compatible with external MCP servers — see [`references/godot-mcp-tools.md`](references/godot-mcp-tools.md).

> [!NOTE]
> Works **with or without** an MCP server. Without MCP, agents fall back to surgical file editing and `godot --headless`.

---

## ✅ Bugs Caught & Tested on Godot 4.8-stable

Critical patterns were checked manually against a real **Godot 4.8-stable** install before documenting them:

| Area | Failure Mode Caught | Fix Documented / Shipped |
|---|---|---|
| **`runtime_bridge.gd`** | `game_get_logs` missed errors; `Input.action_press()` skipped `_unhandled_input()`; `action_tap` froze during hitstop; accepted HTTP `POST` lines | `Mutex`-guarded `Logger` (`4.5+`), `InputEventAction` dispatch, `ignore_time_scale = true` timer, debug-only startup, HTTP/non-JSON drop, fail-closed auto-shared 128-bit token |
| **`testing-and-ci.md`** | Bare `assert()` / `SCRIPT ERROR` and `--quit-after` still exit `0` in `--headless` | Return-`true` sentinel + failing watchdog (`quit(1)`) + log error scan |
| **`voxel-sandbox-3d.md`** | CCW winding produced inside-out cubes; `vertex_color_use_as_albedo` defaults `false`; `int()` broke negative DDA | `CLOCKWISE` winding (`BoxMesh`), feet-origin inset AABB, `create_trimesh_shape()`, `floori()` / `INF` DDA guards |
| **`tower-defense.md` & Nav** | Side-pocket enemy trap passed `spawn → goal`; `bake_navigation_mesh(false)` stayed empty for 4+ frames | Unique active-enemy-cell path check; `NavigationServer3D` runtime bake + `map_get_iteration_id() != 0` |
| **`fps-arena-3d.md`** | Hitscan skipped `Area3D` hurtboxes; enemy i-frames dropped 7/8 shotgun pellets | `collide_with_areas = true` (Layer 3 excluded), no enemy i-frames, no gun `time_scale` hitstop |
| **`chess.md` & `rts-vertical-slice.md`** | Start-pos perft missed EP pin/underpromotion/rook-capture; AI pop deadlock; `var w := economies[0]["wood"]` parse error | Pos 3–5 perft + mate-on-100th-half-move; House-first AI + pop reservation; typed `TeamEconomy`; `AStarGrid2D` traps |

<p align="center">
  <img src="Robot_building_game_level_2K_202608161836.jpeg" alt="AI Agent Building Godot Game Level concept illustration" width="100%">
</p>

---

## 📚 What Else Is Inside

- **14 Godot 4.x reference guides:** GDScript 2.0, Scenes & Nodes, `.tscn`/`.tres`/`.uid`, Physics 2D/3D, UI & I18n, Animation & `Trail3D`, Audio, Shaders, Multiplayer/RPC, [Testing & CI](references/testing-and-ci.md), [Export & Web COOP/COEP](references/export-and-release.md), [Curated MIT Addons](references/ecosystem-addons.md), [Starter Assets & CC0 Guide](references/assets-starter-kit.md), and [MCP Operations](references/godot-mcp-tools.md).
- **8 reusable patterns (`references/patterns/`):** `game-shell`, `game-loop-workflow`, `grid-logic`, `combat-and-damage`, `spawning-and-difficulty`, `precision-mobility`, `pathfinding-and-navigation`, `procedural-chunk-worlds`.
- **Verification & Governance:** [MANIFEST.md](MANIFEST.md) · [CHANGELOG.md](CHANGELOG.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md) · [Eval Suite](tests/eval-suite.md)

## 📄 License & Attribution Notice

Distributed under the [MIT License](LICENSE).

Any commercial game titles mentioned in `references/blueprints/INDEX.md` or blueprint prose are referenced strictly as descriptive mechanical comparisons. This repository is not affiliated with, endorsed by, or sponsored by any third-party publisher or trademark holder; all third-party trademarks belong to their respective owners.
