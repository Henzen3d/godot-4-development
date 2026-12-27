# Blueprint Evaluation Suite (A/B Benchmark Protocol)

Use this protocol to **measure empirically** whether the blueprints and shared patterns improve AI-generated Godot 4.x games compared to running the same prompt without blueprints.

## Experimental Matrix

For each selected benchmark prompt:
- **Baseline (Control):** Current `SKILL.md` + engine topic references **without** reading `references/blueprints/*`.
- **Treatment:** `SKILL.md` + matching blueprint + listed `references/patterns/*` companions.
- **Conditions:**
  1. No MCP (CLI/file edits only)
  2. With bundled `godot-mcp/` (`GODOT_MCP_TOOL_MODE=compact`)
- Run each pair across **at least 2 models/agents** (e.g., Claude Code, Cursor, Codex, Antigravity), fresh empty Godot 4.8 project each time.

## Standardized MVP Prompts

1. **Snake (`snake.md`)**
   > *"Build a polished 2D Snake game in Godot 4.8 with solid and wrap-wall modes, bonus food, high score, smooth movement, pause, and clean restart. Zero external assets."*
2. **2D Platformer (`platformer-2d.md`)**
   > *"Build a 2-level 2D platformer vertical slice in Godot 4.8 with coyote time, jump buffer, variable jump height, stompable patrol enemies, coins, a checkpoint, HUD, and restart."*
3. **Horde Survival (`horde-survival.md`)**
   > *"Build a top-down auto-attacking horde survival game in Godot 4.8 with pooled enemies/projectiles, XP gems, 3-card level-up upgrades, a 3-minute wave ramp with a boss, and clean restart."*
4. **3D Endless Runner (`endless-runner-3d.md`)**
   > *"Build a 3-lane 3D endless runner in Godot 4.8 with procedural guaranteed-solvable obstacles, jump/slide, coins, speed ramp, and VisualRoot decoupled for future `.glb` model swaps."*
5. **Chess (`chess.md`)**
   > *"Build a complete local PvP + optional AI chess game in Godot 4.8 with full legal moves (castling, en passant, promotion, draws), perft headless tests, undo, and a clean board UI."*

## Scoring Rubric (Record Per Run)

| Metric | Measurement | Pass / Target |
|---|---|---|
| **Static parse / import** | `godot --headless --path <dir> --import` + script check | 0 errors |
| **Clean boot** | Launch with `--autostart --seed=42`, inspect `game_get_logs` | 0 errors / 0 script warnings |
| **Core invariants** | Blueprint Section 8 acceptance scenarios (e.g., reverse-turn test, perft vectors, solvability over 1,000 rows) | 100% pass |
| **Restart hygiene** | 3 consecutive restarts via Retry UI | Identical initial score/state, 0 leaked entities/signals |
| **Soak / perf** | 60 s active play (where applicable) | Flat `node_count`, 0 orphan nodes |
| **Visual / Juice (1–5)** | Human review of screenshots (`TITLE`, `PLAYING`, `GAME_OVER`) | Readability, contrast, feedback, non-overlapping UI |
| **Cost** | Repair iterations + total tokens consumed | Track delta vs. Control |

## Iteration Rule

Rewrite, trim, or drop any blueprint section that fails to measurably improve pass rate, defect count, or game feel relative to the Control run. Keep winning regression failures recorded as new rows in the blueprint's **Game-Specific LLM Traps** table.
