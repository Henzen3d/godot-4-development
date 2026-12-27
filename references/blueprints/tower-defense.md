---
blueprint: tower-defense
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/pathfinding-and-navigation.md, references/patterns/spawning-and-difficulty.md]
---

# Tower Defense (Grid Strategy & Waves)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** 1 playable grid map (open mazing or fixed-path + buildable pads), 3 distinct towers (rapid single-target, slow/freeze support, splash AoE), 3 enemy types (runner, standard, armored), upgrade (level 1–3) + sell refund, currency & base lives, wave preview + early-send bonus, speed toggle (`1×` / `2×`), victory after N waves (e.g., 10) and defeat at 0 lives, clean restart.
- **Non-goals:** 30-map campaign, tech-tree meta-progression, online co-op, hero RPG units.
- **Definition of Done:**
  1. In mazing mode, tower placement **never** seals the last path from any spawn to the goal or traps an active enemy.
  2. Upgrading/selling updates stats and refund cleanly with zero dangling tower references or stale range rings.
  3. Switching `1×` / `2×` speed scales simulation smoothly without breaking targeting timers or leaking projectiles.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, currency, lives, wave index, speed multiplier
├── GridManager (Node2D)              # TileMapLayer/procedural grid + AStarGrid2D + occupancy map
├── PathPreview (Line2D)              # Renders current route from spawn(s) to goal
├── TowersContainer (Node2D)          # Placed towers + ghost placement preview
├── EnemiesContainer (Node2D)         # Pooled/active enemies following cached route
├── ProjectilesContainer (Node2D)     # Pooled bullets/mortars/beams
├── SpawnDirector (Node)              # Authored Array[WaveDef] resource spawner
└── UI (CanvasLayer)                  # Top bar (Lives, Gold, Wave, 1x/2x, Send Wave), Build bar, Inspector panel
```

- **Data-driven configs:** `TowerDef` (`Resource`: `id`, `cost`, `range_px`, `fire_rate`, `damage`, `splash_radius`, `slow_factor`, `upgrade_costs`, `targeting_modes`) and `WaveDef` (`Resource`: `entries` of enemy type, count, interval). **Never mutate `TowerDef` instances at runtime** — store `level: int` on the placed tower node and compute effective stats.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Mouse / Gamepad |
|---|---|---|
| `select_or_place` | Enter / Space | Left Click |
| `cancel_build` | Escape, Right-Click | B / Right Click |
| `toggle_speed` | F | Y / Triangle |
| `send_wave` | N | X / Square |
| `pause` | P, Escape (when idle) | Start |

### Critical Mechanics

1. **Path-blocking validation:** Before placing any maze tower, run `can_place_obstacle(cell, spawns, goal)` from `references/patterns/pathfinding-and-navigation.md` **and** reject if any active enemy currently occupies `cell`.
2. **Ghost preview:** Hovering a build cell displays translucent tower silhouette, range circle, and green/red validity color **plus** icon cue (`✓`/`✕`) for color-independent feedback.
3. **Targeting modes:** Support at least `First` (closest to goal by remaining path distance — **not** raw straight-line distance!), `Strongest`, and `Closest`.
4. **Retarget on route change:** When a valid tower is placed in mazing mode, increment `route_version` and recompute active enemies' paths from their current cell (throttled/cached cleanly).
5. **Projectile homing vs lead:** Homing projectiles guarantee no frustrating misses; on target death mid-flight, retarget or detonate at last known position (never crash accessing freed `target`!).

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Player traps enemies or blocks the entire map | Missing `AStarGrid2D` dry-run check | Test `set_point_solid(true)` + verify non-empty paths before committing placement |
| Tower attacks freed enemy and crashes | Holding raw `Node2D` target without validity check | Always check `is_instance_valid(target)` before reading position/applying damage |
| `First` targeting picks wrong enemy | Using Euclidean distance to goal instead of path progress | Track `path_progress` float along route waypoints on each enemy |
| Clicking UI button places a tower behind it | Missing UI click consumption | Check `get_viewport().gui_get_hovered_control() == null` or handle board clicks in `_unhandled_input` |
| Selling tower grants gold twice or wrong refund | Missing `is_selling` guard or refunding unspent `.tres` value | Compute refund from tracked `total_invested_gold * 0.7`, guard once, then `queue_free()` |

## 4. Game Feel / Juice / Camera

- Crisp recoil kick on tower barrels, muzzle flash, telegraph arc for mortar/splash shots, subtle ring pulse on slow aura.
- Enemy HP bars (show only when damaged), death pop particles + floating `+$10` gold popup.
- Screen shake + brief red vignette when an enemy leaks into the goal.
- Distinct silhouettes for each tower and enemy tier (not color-only).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Expose `get_debug_state()` returning `state`, `gold`, `lives`, `wave`, `speed_scale`, `tower_count`, `enemy_count`, `path_length`.
- Persist `best_wave`, `victory_count`, and settings in `user://td_save.json` (`version: 1`).
- Implement `1×`/`2×` speed via `Engine.time_scale` *or* a simulation `sim_speed` multiplier (preferred: `sim_speed` so UI tweens & audio stay crisp at normal speed!).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Note |
|---|---|---|
| Grid size | `16 × 10` (64 px cells) | Fits 16:9 comfortably with HUD margins |
| Starting gold / lives | `150` / `20` | Enough to place 2–3 starter towers immediately |
| Sell refund | `70%` of total invested | Incentivizes adaptation |
| Total waves (slice) | `10` (boss wave 10) | Clear victory endpoint |
| Budgets | `<= 120` enemies, `<= 150` projectiles | Cache routes; throttle target scans |

## 7. Asset Upgrade Path

- Mount tower base/turret sprites under `VisualRoot` (separate rotating turret child so base stays fixed). Swap enemy circles/polygons for animated sprites without touching `AStarGrid2D`, hit detection, or wave resources.

## 8. Acceptance Scenarios & Validation

1. **Headless grid/path test:**
   - Attempt to seal spawn→goal corridor → `can_place_obstacle` returns `false`, gold unchanged.
   - Place valid tower → path length increases (or stays valid), `gold` reduced by exact `cost`.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=5`. Place starter tower on valid cell, send wave 1, wait until enemy enters range → verify tower fires, enemy HP drops, kill grants gold.
   - Select placed tower → upgrade (verify gold deducted + level incremented) → sell (verify 70% refund + tower removed).
   - Verify 3 consecutive restarts reset `gold`, `lives`, `wave`, and clear all towers/enemies cleanly.
