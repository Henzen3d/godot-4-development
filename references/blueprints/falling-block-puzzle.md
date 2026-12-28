---
blueprint: falling-block-puzzle
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/grid-logic.md]
---

# Falling-Block Puzzle (Original Grid Stacker)

> **IP / Legal Hygiene Notice:** Falling-block puzzle clones have faced strict copyright and trade-dress enforcement in the past (including look-and-feel visual styling and trademarked music). When generating a game from this blueprint, **always create an original title, visual theme, palette, board framing, sound effects, and music** — never imitate commercial logos, exact soundtrack motifs, or proprietary branding.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Single-player `10 × 20` falling-block stacker (plus 2–4 hidden spawn rows above visible top), **7-bag randomizer**, rotation with **wall kicks**, **ghost preview**, **hold slot** (once per piece drop), **next-piece queue** (3–5 previews), **lock delay** with bounded move resets, soft drop + hard drop, line-clear scoring (single/double/triple/quad + back-to-back combo), progressive level speed curve, pause, game over, high-score persistence, clean restart.
- **Non-goals:** Online battle royale, copyrighted music themes, proprietary brand look-alikes.
- **Definition of Done:**
  1. Pure logic model passes headless tests for 7-bag distribution, line clears, wall kicks, hold-once-per-drop, and top-out game over.
  2. Rotating near walls or stacked blocks applies valid kick offsets instead of silently failing or overlapping.
  3. Holding left/right implements responsive **DAS + ARR** (Delayed Auto Shift + Auto Repeat Rate) for crisp feel.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # GameState, FallingBlockModel, gravity/lock/DAS timers, RNG
├── BoardView (Node2D)              # Draws board grid, locked cells, ghost, active piece (1 draw call!)
│   └── ClearParticles (CPUParticles2D)
├── AudioController (Node)          # Original synthesized rotate/move/drop/clear/level-up SFX
└── UI (CanvasLayer)                # Hold box, Next queue, Score/Level/Lines/Best, Title/Pause/GameOver
```

- Keep `FallingBlockModel` (`RefCounted`) 100% pure (no Node imports) so all rules test cleanly headlessly.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_left` / `move_right` | A/D, Left/Right | D-pad / Left Stick |
| `rotate_cw` / `rotate_ccw` | Up/X/W , Z/Ctrl | A / B |
| `soft_drop` / `hard_drop` | Down/S , Space | D-pad Down / Y |
| `hold` | C / Shift | LB / RB |
| `pause` | Escape, P | Start |

### Essential Modern Stacker Rules

1. **7-Bag Randomizer (Seeded Fisher–Yates):** Put all 7 piece types `[I, O, T, S, Z, J, L]` in a bag, shuffle using **Fisher–Yates with your seeded `RandomNumberGenerator`** (never `Array.shuffle()`, which uses Godot's **global** RNG and breaks `--seed=N`!), pop until empty, then refill.
2. **SRS-like Wall Kick Table (Godot Y-Down!):** Published Guideline SRS tables use **Y-up**; Godot 2D is **Y-down** (`dy > 0` = down), so **negate the Y component** of every published offset. Test `(0, 0)` first, then the ordered `(dx, dy)` kick offsets (`J/L/S/T/Z` share one table; `I` uses its own; `O` does not rotate). Accept the first valid offset; abort rotation only if all fail.
3. **Hold Slot:** Swap active piece with `hold_type` (or draw next if empty), reset rotation/spawn pos, set `can_hold = false` until the next piece locks.
4. **Lock Delay:** When grounded on stack/floor, start `0.5 s` lock timer before locking. Moving or rotating resets the timer (capped at e.g. `15` resets to prevent infinite stalling!).
5. **Hard Drop:** Compute `ghost_y` by dropping straight until collision, snap immediately, grant small bonus (`2 × cells_dropped`), lock immediately (skip lock delay).

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Same piece spawns 4× in a row | Pure uniform `randi() % 7` | Use shuffled 7-bag queue |
| Rotating near a wall does nothing or clips out of bounds | Naive rotation with no kick table | Test ordered kick offsets before rejecting rotation |
| Piece locks instantly the millisecond it touches ground | Missing lock delay | Add `0.5 s` grounded lock timer with capped move-reset counter |
| Infinite hold-swapping stalls piece in mid-air | Missing `can_hold` flag | Lock hold after 1 swap until piece locks |
| Multi-line clear skips a row | Clearing top-down or mutating array while iterating forward | Filter non-full rows into a new array, prepend empty rows to match height |
| Instant death when spawning under high stack | Only checking visible `20` rows | Reserve `2` hidden buffer rows above visible grid; top-out when spawn overlaps **or** a piece locks **entirely inside the hidden buffer rows** (above visible playfield) |
| `--seed=N` produces different piece order | Calling `bag.shuffle()` (global RNG) | Implement Fisher–Yates shuffle using `rng.randi_range(0, i)` |
| Wall-kicks push pieces upward instead of down | Copying Y-up SRS tables into Y-down Godot | Negate `dy` from published Guideline SRS tables |

## 4. Game Feel / Juice / Camera

- Distinct **shapes/patterns + palette** inside each tile for colorblind accessibility.
- Ghost piece outline clearly distinct from solid locked cells.
- Crisp brief flash/collapse animation (`0.12 s`) on line clear + particle shimmer + rising chime for combos.
- Tiny thump screen offset (`2–3 px`) on hard drop.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `score`, `level`, `lines`, `active_piece`, `hold_piece`, `can_hold`, `locked_cells`, `bag_remaining`.
- Persist `high_score` and `best_lines` in `user://stacker_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Board size | `10 × 20` (+2 hidden spawn rows) | Fixed |
| DAS / ARR | `0.15 s` / `0.04 s` | Snappy horizontal feel |
| Lock delay / max resets | `0.5 s` / `15` | Prevents stalling |
| Gravity interval | `maxf(0.05, 0.8 * pow(0.8, level - 1))` | Lv 1 `0.80 s` → Lv 15 `0.05 s` floor |
| Scoring (× level) | 1L `100`, 2L `300`, 3L `500`, 4L `800` | Soft `+1`/row, Hard `+2`/row |
| B2B & Combo | B2B `1.5×` (quad-only; breaks on 1–3L) | Combo `+50 × combo_index × level` (starts at `1` after 1st clear in chain) |

## 7. Asset Upgrade Path

- Replace procedural rounded blocks in `BoardView._draw()` with themed tileset sprites + particle shaders while keeping `FallingBlockModel` untouched.

## 8. Acceptance Scenarios & Validation

1. **Headless logic test:**
   - Pull 7 pieces → assert exact set of all 7 distinct shapes.
   - Fill 2 rows completely, drop locking piece → assert both rows cleared, `lines == 2`, board height intact.
   - Press `hold` twice without locking → second hold rejected.
   - Rotate against left wall → valid wall kick repositions cleanly without out-of-bounds overlap.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=21`. Verify `state == "PLAYING"`. Inject `move_right`, `rotate_cw`, `hard_drop` → verify `locked_cells` increases and `score` increases.
   - Verify 3× clean restart resets `score`, `lines`, `level`, `hold_piece`, and `locked_cells`.
