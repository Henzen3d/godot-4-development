# Game Blueprints — Index & Router

On-demand, vertical-slice-scoped blueprints for building **complete, polished, verifiable Godot 4.x games** with AI coding agents.

## Reading Rule (Keep Context Lean)

1. Load **exactly one** blueprint matching the user's request.
2. Load only the **2–3 listed `companions`** (`references/patterns/*.md`) before writing those subsystems.
3. Load engine-topic references (`references/*.md`) only when API details are needed.
4. Before finalizing, run the blueprint's **Acceptance Scenarios & Validation** (static import/check + headless logic tests + runtime/MCP playtest when available).
5. **Greenfield vs Existing Project:** if a `project.godot` already exists, respect its autoloads, InputMap, physics layers, and scene conventions instead of blindly overwriting them.
6. **Open-ended / original ideas:** if no blueprint matches closely, load [`../patterns/game-loop-workflow.md`](../patterns/game-loop-workflow.md) + [`../patterns/game-shell.md`](../patterns/game-shell.md).

## Intellectual Property & Naming Hygiene

All blueprint filenames and headings use **generic mechanical genre names**. Comparable commercial titles listed below serve solely as **routing triggers and mechanical reference points** — this repository is not affiliated with, endorsed by, or sponsored by any trademark holder. When generating a game, **always create an original title, art direction, palette, audio, dialogue, and level layouts**; never copy copyrighted characters, sprites, level geometry, music, or brand trade dress.

> *Legal note:* Falling-block puzzle games carry heightened historical copyright/trade-dress scrutiny (e.g., Tetris vs. clones) and trademarked audio themes. Use distinctly original visuals, naming, audio, and framing when building that archetype.

---

## Blueprint Catalog

### 2D Arcade & Puzzle

| Blueprint | Comparable Trigger Phrases (Routing Only) | Scope / Wave | Engine Min | Companions |
|---|---|---|---|---|
| [`snake.md`](snake.md) | Snake, cobrinha, nibbles, grid eater | Complete (MVP) | 4.3 | `game-shell`, `grid-logic` |
| [`one-button-flyer.md`](one-button-flyer.md) | One-button flyer, Flappy Bird-like, tap-to-flap | Complete (W2) | 4.3 | `game-shell`, `spawning-and-difficulty` |
| [`paddle-duel.md`](paddle-duel.md) | Paddle duel, Pong-like, 2-player rally | Complete (W3) | 4.3 | `game-shell` |
| [`brick-breaker.md`](brick-breaker.md) | Brick breaker, Breakout, Arkanoid-like | Complete (W2) | 4.3 | `game-shell`, `spawning-and-difficulty` |
| [`falling-block-puzzle.md`](falling-block-puzzle.md) | Falling-block puzzle, Tetris-like, block stacker | Complete (W3) | 4.3 | `game-shell`, `grid-logic` |
| [`chess.md`](chess.md) | Chess, xadrez, board strategy with AI | Complete (MVP) | 4.3 | `game-shell`, `grid-logic` |

### 2D Action, Platformers & Survival

| Blueprint | Comparable Trigger Phrases (Routing Only) | Scope / Wave | Engine Min | Companions |
|---|---|---|---|---|
| [`platformer-2d.md`](platformer-2d.md) | Classic 2D platformer, side-scroller, Mario/Celeste-like; **+ add `precision-mobility.md` for** ninja platformer / *The Messenger*-style (wall jump, air dash, cloudstep/pogo, grapple) | Complete slice (MVP) | 4.3 | `game-shell`, `combat-and-damage` *(+ `precision-mobility` when requested)* |
| [`run-and-gun-boss-rush.md`](run-and-gun-boss-rush.md) | Run-and-gun, boss rush, *Cuphead*-style telegraphed boss fight & parry | Vertical slice (W2) | 4.3 | `game-shell`, `combat-and-damage`, `spawning-and-difficulty` |
| [`metroidvania.md`](metroidvania.md) | Metroidvania, *Hollow Knight*-style interconnected map, ability gates, melee pogo, save benches | Vertical slice (W2) | 4.3 | `game-shell`, `combat-and-damage`, `precision-mobility` |
| [`horde-survival.md`](horde-survival.md) | Survivors-like, bullet heaven, *Vampire Survivors*-like, auto-attack horde | Complete slice (MVP) | 4.3 | `game-shell`, `combat-and-damage`, `spawning-and-difficulty` |

### Strategy

| Blueprint | Comparable Trigger Phrases (Routing Only) | Scope / Wave | Engine Min | Companions |
|---|---|---|---|---|
| [`tower-defense.md`](tower-defense.md) | Tower defense, TD, maze defense, waves & turrets | Complete slice (W2) | 4.3 | `game-shell`, `pathfinding-and-navigation`, `spawning-and-difficulty` |
| [`rts-vertical-slice.md`](rts-vertical-slice.md) | RTS, real-time strategy, *Age of Empires*-style gathering, base building, box select | Vertical slice (W3) | 4.3 | `game-shell`, `pathfinding-and-navigation`, `combat-and-damage` |

### 3D Benchmarks & Action

| Blueprint | Comparable Trigger Phrases (Routing Only) | Scope / Wave | Engine Min | Companions |
|---|---|---|---|---|
| [`endless-runner-3d.md`](endless-runner-3d.md) | 3D endless runner, lane runner, *Subway Surfers*/*Temple Run*-style | Complete slice (MVP) | 4.3 | `game-shell`, `spawning-and-difficulty` |
| [`fps-arena-3d.md`](fps-arena-3d.md) | 3D FPS arena, wave shooter, first-person combat | Vertical slice (MVP/W2) | 4.3 | `game-shell`, `combat-and-damage`, `pathfinding-and-navigation` |
| [`voxel-sandbox-3d.md`](voxel-sandbox-3d.md) | Voxel sandbox, block builder, *Minecraft*-style chunks & digging | Vertical slice (W3) | 4.3 | `game-shell`, `procedural-chunk-worlds` |

## Shared Mechanics Patterns (`references/patterns/`)

- [`game-shell.md`](../patterns/game-shell.md) — Lifecycle, clean restart, InputMap/gamepad, zero-asset boot, versioned saves, `--autostart`/`--seed`, `get_debug_state()`.
- [`game-loop-workflow.md`](../patterns/game-loop-workflow.md) — One-round clarification, one-page brief, iterative pass budgets, exploit checks, and honest handover card for open-ended ideas.
- [`grid-logic.md`](../patterns/grid-logic.md) — Pure data board, negative-safe cell math, fixed-step ticks, FIFO input queue, deterministic free-cell pick.
- [`combat-and-damage.md`](../patterns/combat-and-damage.md) — Hitbox/hurtbox layers, i-frames, deferred physics safety, telegraph→active→recovery, decoupled hit feedback.
- [`spawning-and-difficulty.md`](../patterns/spawning-and-difficulty.md) — Seeded wave director, bounded difficulty clamps, object pooling, performance/soak budgets.
- [`precision-mobility.md`](../patterns/precision-mobility.md) — Wall slide/jump, air dash, pogo/cloudstep bounce, grapple hook, corner correction, room-transition momentum.
- [`pathfinding-and-navigation.md`](../patterns/pathfinding-and-navigation.md) — `AStarGrid2D` vs `NavigationAgent`, TD path-blocking check, flow fields, soft unit separation.
- [`procedural-chunk-worlds.md`](../patterns/procedural-chunk-worlds.md) — Flat chunk byte arrays, `floori`/`posmod` coords, face culling, neighbor remeshing, 3D DDA raycast, delta saves.

## Evaluation & Quality Verification

See [`../../tests/eval-suite.md`](../../tests/eval-suite.md) for the standardized A/B benchmark prompts and scoring rubric to validate whether blueprints measurably improve generated-game quality across agents.
