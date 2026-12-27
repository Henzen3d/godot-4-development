---
blueprint: tower-defense
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/pathfinding-and-navigation.md, references/patterns/spawning-and-difficulty.md]
---

# Tower Defense (Open-Grid Mazing Strategy)

## 0. Scope Contract, Non-Goals & Definition of Done

- **M1 is strictly Open-Grid Mazing:** `16 × 10` grid (`64 px` cells), fixed spawn `(0, 5)` → goal `(15, 5)`, `4–6` seeded static rock cells so the opening route bends, players place towers directly on walkable cells to shape the maze. *(Fixed-path pads are an optional variant only when explicitly requested.)*
- **Core features:** 3 distinct towers (`Pulse`, `Frost`, `Mortar`), 3 regular enemies (`Runner`, `Standard`, `Armored`) + Wave 10 `Boss`, upgrade (L1–L3) + sell refund (`70%`), wave preview + early-send bonus, `1×`/`2×` simulation speed, victory after Wave 10, defeat at `0` lives, clean restart.
- **Non-goals:** 30-map campaign, tech-tree meta-progression, online co-op, hero RPG units.
- **Definition of Done:**
  1. Tower placement **never** seals spawn → goal **or** traps any active enemy inside a side pocket.
  2. Upgrading/selling updates stats and refund cleanly with zero dangling references or stale range rings.
  3. Switching `1×` ↔ `2×` scales movement, fire cooldowns, projectiles, slows, and spawns identically via `sim_dt`.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, gold, lives, wave, sim_speed, prep_timer
├── GridManager (Node2D)              # Position (0, 64); 1024×640 grid + AStarGrid2D + occupancy
├── PathPreview (Line2D)              # Renders current route from spawn(0,5) to goal(15,5)
├── TowersContainer (Node2D)          # Placed towers + ghost placement preview
├── EnemiesContainer (Node2D)         # Pooled/active enemies following cached route
├── ProjectilesContainer (Node2D)     # Pooled bullets/mortars
├── SpawnDirector (Node)              # Authored Array[WaveDef] resource spawner
└── UI (CanvasLayer)                  # ALL root containers MOUSE_FILTER_IGNORE!
    ├── TopBar (Control)              # (0..1280, 0..64): Lives, Gold, Wave, 1x/2x, Send Wave
    └── SidePanel (Control)           # (1024..1280, 64..720): Build bar + selected Tower Inspector
```

- **Data-driven configs:** `TowerDef` (`Resource`) and `WaveDef` (`Resource`). **Never mutate `.tres` instances at runtime** — store `level: int` and `total_invested_gold: int` on each placed tower node.

## 2. Core Loop, Rules & Data Contracts

### InputMap & Layout (`1280 × 720`)

- Keep Grid at `(0, 64)` (`1024 × 640`), TopBar at `(0..1280, 0..64)`, SidePanel at `(1024..1280, 64..720)` so UI never obscures playable cells. Handle map clicks in `_unhandled_input` using `event.position` (drop `gui_get_hovered_control()` hacks; set `MOUSE_FILTER_IGNORE` on non-interactive HUD containers).

| Action | Keyboard | Mouse / Gamepad |
|---|---|---|
| `select_or_place` | Enter / Space | Left Click |
| `cancel_build` | Escape, Right-Click | B / Right Click |
| `toggle_speed` | F | Y / Triangle |
| `send_wave` | N | X / Square |
| `pause` | P, Escape (when idle) | Start |

### Critical Mechanics

1. **Pocket-safe blocking validation:** Before placing, call `can_place_obstacle(cell, [spawn], goal, active_enemy_cells)` from `references/patterns/pathfinding-and-navigation.md` §2 (verifies non-empty path from spawn AND from **every unique active enemy cell**, plus rejects spawn, goal, rock, tower, or enemy-occupied cells).
2. **`sim_dt` rule (`1×` / `2×`):** Compute `var sim_dt := delta * sim_speed` manually for **all** gameplay clocks (movement, tower fire cooldowns, projectile flight, slow durations, spawn & prep timers). **Never** use `Timer` nodes or `create_timer()` for gameplay simulation when using `sim_speed`.
3. **Targeting modes:** `First` = **smallest remaining path distance to goal** (`dist_to_next_waypoint + remaining_segments_length` — NOT distance already walked!), `Strongest`, and `Closest`. Filter candidates with `is_instance_valid(e) and not e.is_queued_for_deletion() and e.hp > 0`.
4. **Wave cadence & victory:** `12 s` prep timer between waves; `Send Wave` is enabled **only** during prep and grants `+roundi(prep_time_left * 3)` gold. Victory triggers **only** when `wave == 10 and not is_spawning and active_enemies == 0 and lives > 0`.
5. **Projectiles:** Homing projectiles prevent frustrating misses; on target death mid-flight, detonate at last known position (splash) or retarget/despawn cleanly.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Enemy trapped in side pocket forever | Checking only `spawn -> goal` & `enemy_cell != cell` | Verify path from **every unique active enemy cell** to `goal` (`pathfinding-and-navigation.md` §2) |
| `2×` speed breaks relative tower DPS | Movement uses `sim_speed` while towers use `Timer` | Drive ALL gameplay clocks from `sim_dt := delta * sim_speed` |
| Rapid tower deals `0` dmg to Armored | Subtractive flat armor (`dmg - armor`) | Use **percentage** reduction: `max(1, roundi(dmg * (1.0 - armor)))` |
| `First` targeting picks wrong enemy after reroute | Tracking distance already walked | Compare **remaining** route distance to goal |
| Slow stacks to freeze/reverse enemies | Multiplying slow factors unboundedly | Non-stacking `max(slow_pct)` clamped to `<= 0.60` |
| Double gold on sell / win mid-wave | Missing `is_selling` guard or checking only `not is_spawning` | Guard sell once; require `active_enemies == 0` for victory |

## 4. Game Feel / Juice / Camera

- Barrel recoil, muzzle flash, mortar arc telegraph, frost pulse ring, damaged-only enemy HP bars, death pops, floating `+$12` popups, subtle shake/vignette on leak. Distinct tower/enemy silhouettes + `✓`/`✕` ghost placement cue.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Expose `get_debug_state()`: `state`, `gold`, `lives`, `wave`, `is_spawning`, `sim_speed`, `tower_count`, `enemy_count`, `path_length`.
- Debug hooks (`OS.is_debug_build()`): `debug_place_tower(cell: Vector2i, id: String) -> bool`, `debug_upgrade_tower(cell: Vector2i) -> bool`, `debug_sell_tower(cell: Vector2i) -> bool`, `debug_send_wave()`.
- Persist `best_wave`, `victory_count`, and settings in `user://td_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Tower | Cost | Range | Rate | L1 Effect | Upgrade (L2 / L3) |
|---|---|---|---|---|---|
| **Pulse** *(Single)* | `50G` | `160 px` | `3.0/s` | `12` dmg | `+60%` (`×1.45` dmg) / `+100%` (`×2.0` dmg) |
| **Frost** *(Slow)* | `70G` | `140 px` | `1.2/s` | `6` dmg + `35%` slow (`2.0 s`) | Slow `45%` / `55%` (cap `60%`, non-stacking) |
| **Mortar** *(Splash)* | `100G` | `220 px` | `0.6/s` | `28` dmg (`80 px` radius) | Radius `95` / `110 px`; ignores armor |

| Enemy | Base HP | Speed | Armor (`%` red.) | Reward | Leak Cost |
|---|---|---|---|---|---|
| **Runner** | `45` | `130 px/s` | `0%` | `+8G` | `-1` life |
| **Standard** | `95` | `85 px/s` | `0%` | `+12G` | `-1` life |
| **Armored** | `160` | `60 px/s` | `35%` | `+20G` | `-2` lives |
| **Boss (W10)** | `900` | `45 px/s` | `25%` | `+100G` | `-5` lives |

- **Start:** `150G`, `20` lives, `10` waves. **HP scaling:** `roundi(base_hp * (1.0 + 0.22 * (wave - 1)))`. **Sell refund:** `70%` of `total_invested_gold`. **Budgets:** `<= 120` enemies, `<= 150` projectiles.

## 7. Asset Upgrade Path

- Mount tower base + rotating turret sprites under `VisualRoot`; swap enemy shapes for animated sprites keeping `AStarGrid2D`, hit detection, and `WaveDef` intact.

## 8. Acceptance Scenarios & Validation

1. **Headless grid, pocket & speed parity tests (sentinel runner):**
   - Seal spawn → goal corridor → `can_place_obstacle` returns `false`, gold unchanged.
   - Place active enemy inside a 1-cell-mouth side pocket, try sealing the mouth → returns `false` (no trapped enemy!).
   - Simulate Wave 1 at `sim_speed = 1.0` vs `2.0` under `--fixed-fps 60` → assert identical enemy leak/kill count and gold outcome.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=5`. Place `Pulse` via `debug_place_tower`, trigger `debug_send_wave()` → verify early-send gold bonus, tower fires, kill grants gold.
   - Upgrade then sell (`70%` refund); restart 3× → resets `gold`, `lives`, `wave`, clears towers/enemies.
