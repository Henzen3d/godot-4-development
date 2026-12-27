---
blueprint: rts-vertical-slice
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/pathfinding-and-navigation.md, references/patterns/combat-and-damage.md]
---

# Real-Time Strategy (2D Top-Down Vertical Slice)

Archetype inspired by classic resource-gathering real-time strategy (*Age of Empires*-style loop). **M1 is strictly 2D top-down (`64 × 40` cells, `32 px`, `AStarGrid2D`, `Node2D` units — no physics bodies, no `NavigationAgent`).** A 3D version is a separate later port (note: a hand-written `project.godot` defaults to `DEFAULT` 3D physics unless Jolt is explicitly configured).

> **Combat companion override:** From `combat-and-damage.md`, use **ONLY** death lifecycle and Resource duplication. **NO i-frames, NO hitstop, NO `Area2D` hitboxes** — attackers call `target.take_damage(dmg)` directly on cooldown so 5 soldiers deal 5× damage without freezing the match.

## 0. Scope Contract, Non-Goals & Definition of Done

- **M1a (Economy & Supply):** `64 × 40` 2D grid map, Wood + Gold nodes (per side: 6 trees, 2 mines), Town Center, Worker gather-deposit-depletion loop, House (`+5` pop cap), typed `TeamEconomy`, self-constructing buildings on timer (no builder unit).
- **M1b (Combat, AI & Victory):** Barracks, Soldier, box/click selection, right-click context orders (`MOVE`, `GATHER`, `ATTACK`, `ATTACK_MOVE`), non-deadlocking scripted AI, single `_end_match()` victory/defeat guard, clean restart. *(Gamepad exception: desktop mouse+keyboard slice explicitly allowed per `game-shell.md`.)*
- **M2 (Later — Only After M1 Passes):** Archer + projectiles, `REPAIR`, rally point, fog of war, mini-map click-to-pan, control groups (`Ctrl+1..3`), optional 3D port.
- **Non-goals:** Tech ages/trees, walls/gates, naval combat, multiplayer lockstep, formations AI.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, match clock, TeamEconomy[2], _end_match() guard
├── Map (Node2D)                      # TileMapLayer/procedural ground + AStarGrid2D + resource nodes
├── Camera2D                          # WASD/Arrow pan (edge pan OFF under --autostart), wheel zoom, clamped
├── SelectionController (Node)        # _unhandled_input left click/drag box, right-click context order
├── BuildingsContainer (Node2D)       # TownCenter, Barracks, House (team_id, train queue, build timer)
├── UnitsContainer (Node2D)           # Worker, Soldier (team_id, state machine, cached A* path)
├── SimpleAI (Node)                   # 1.5 s decision tick for team 1
└── UI (CanvasLayer)                  # HUD + SelectionBoxDraw (ALL containers MOUSE_FILTER_IGNORE!)
    └── EndOverlay (Control)          # Victory / Defeat + Retry (PROCESS_MODE_ALWAYS)
```

- **Typed economy (`class_name TeamEconomy extends RefCounted`):** Never use `Array[Dictionary]` — `var w := economies[0]["wood"]` is a **parse error** in Godot 4.8 (`inference_on_variant`). Both player and AI call the **exact same** `try_spend(wood, gold)`, `reserve_pop(n)`, and `release_pop(n)` methods. Queued units reserve population **at order time**.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard / Mouse |
|---|---|
| `cam_left/right/up/down` | WASD / Arrow Keys |
| `select` (drag box / single) | Left Mouse (`< 6 px` drag = single click; use `Rect2.abs()`) |
| `command` (context move/gather/attack) | Right Mouse |
| `cam_zoom_in/out` | Mouse Wheel |
| `cancel` / `pause` | Escape / P |

### Unit Orders & State Machines

- **Worker:** `IDLE -> MOVE_TO_RESOURCE -> GATHER -> RETURN_TO_DROPOFF -> DEPOSIT -> loop`.
  - **Depletion rule:** `node.take(n) -> int` returns amount actually removed; skip nodes with `amount <= 0 or is_queued_for_deletion()` (`is_instance_valid()` stays `true` during the `queue_free()` frame!). On empty node: deposit carried cargo first, then seek nearest valid matching resource; if none, `IDLE`.
- **Combat (`MOVE` vs `ATTACK_MOVE`):**
  - `ATTACK_MOVE`: walk toward destination; on enemy unit **or** building within aggro (`5` cells), fight it, then resume destination.
  - `MOVE`: ignore aggro until arrival.
  - Priority: **explicit player order > current target > auto-acquire**.
- **Context right-click:** Enemy unit/building → `ATTACK`; Resource node with mixed selection → workers `GATHER`, soldiers `MOVE`; Walkable ground → `MOVE` (spread into formation offset slots so units never stack!).
- **Stuck recovery:** Any moving unit with zero cell progress for `2.0 s` repaths once; if still blocked/empty path, transition to `IDLE`.
- **Buildings:** Self-construct on timer once placed (no builder unit in M1); reject footprints overlapping units, buildings, resources, out-of-bounds, or cutting `TC <-> resources` / `TC <-> enemy` (`pathfinding-and-navigation.md` §2).

### Non-Deadlocking AI Script (Tick Every `1.5 s`, Team 1)

First affordable step wins; if step 1 or 3 is **needed but unaffordable, save for it** (do not spend resources on soldiers first!):
1. `pop_used + queued >= pop_cap - 1 and pop_cap < 30` → build `House`
2. `workers < 5` → train `Worker`
3. no `Barracks` → build `Barracks`
4. train `Soldier`; once `4` idle soldiers exist, issue `ATTACK_MOVE` **once** to that wave toward player TC

*(Assign any idle workers to nearest valid Wood/Gold node at the start of every tick.)*

## 3. Game-Specific LLM Traps (`AStarGrid2D` + RTS)

| Symptom | Cause | Fix |
|---|---|---|
| Workers never walk to mine/TC | Path to a **solid** cell returns empty | Target a **free cell adjacent** to the building/resource footprint |
| Unit freezes after placement | Path starting on a solid cell returns empty | Reject building footprints containing any unit |
| Units clip diagonally through corners | `diagonal_mode` defaults to `ALWAYS` | Set `AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES` |
| Units walk along cell top-left corners | Grid point positions default to origin | Set `astar.offset = Vector2(cell_size * 0.5, cell_size * 0.5)` |
| Buildings stop blocking after resize | Calling `update()` after region setup wipes solids | Configure region/size/offset and call `update()` **once**, then mark solids |
| Full-screen overlay eats all clicks | Default `mouse_filter` on `Control` is `STOP` | Set `MOUSE_FILTER_IGNORE` on `SelectionBoxDraw` & HUD roots; handle map input in `_unhandled_input` |
| Units stack on 1 pixel | Sending identical target cell to whole group | Assign grid/spiral offset slots around destination + soft separation |
| Match crashes or double-ends on tie | Both TCs hit 0 HP in same frame | Single `_end_match(victory)` guard (tie → `DEFEAT`); halt AI and unit ticks immediately |

## 4. Game Feel / Juice / Camera

- Green selection rings, command pulse pings (move / red attack / gold gather), HP bars when selected/damaged, self-construction & train-queue progress bars.
- Distinct silhouettes + team colors/banners (color-independent readability).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `match_time`, `player_wood`, `player_gold`, `player_units`, `player_buildings`, `ai_units`, `ai_buildings`, `pop_used`, `pop_cap`, `queue`, `worker_states`, `selected_count`, `player_tc_hp`, `ai_tc_hp`, `seed`, `paused`, `time_scale`.
- Test hooks (guarded by `OS.is_debug_build()`, since bridge `mouse_click` does not drag or update `get_global_mouse_position()`): `debug_select_rect(screen_rect: Rect2)` and `debug_command(cell: Vector2i)`. Read clicks from `event.position`.
- Persist `wins`, `best_time`, and camera pan speed in `user://rts_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Entity / Param | Cost | Time | HP | Stats / Notes |
|---|---|---|---|---|
| **Worker** | `50W` | `10 s` | `30` | Carry `10`, harvest `2.0 s` |
| **Soldier** | `60W, 20G` | `12 s` | `60` | `8 dmg / 1.0 s`, range `1 cell` |
| **House** | `50W` | `8 s` | `200` | `+5` pop cap (max `30`) |
| **Barracks** | `120W` | `15 s` | `300` | Trains Soldiers |
| **Town Center** | — | — | `600` | Start `200W, 100G`, `3` Workers, cap `4` |
| **Resources / Side** | — | — | — | `6` Trees (`200` ea), `2` Mines (`300` ea) |
| **Units / AI** | — | — | — | Speed `3 cells/s`, Aggro `5 cells`, `<= 30` units/team, AI tick `1.5 s` |

## 7. Asset Upgrade Path

- Mount stylized 2D sprites (or later 3D `.glb` meshes inside `VisualRoot` in an M2 3D port) separate from selection rings and logical grid occupancy.

## 8. Acceptance Scenarios & Validation

1. **Autonomous AI test (catches deadlock, `AStarGrid2D`, and `ATTACK_MOVE` bugs at once!):**
   - Run headless with `--fixed-fps 60 -- --autostart --seed=11 --no-save` for **4 simulated minutes** with zero player input → assert AI built House + Barracks, trained Soldiers, and **`player_tc_hp < 600`** with zero script errors.
2. **M1 Economy & Combat checks (headless / MCP):**
   - Select worker (`debug_select_rect`), send to resource (`debug_command`) → Wood/Gold increases; deplete node → worker deposits cargo and switches node (never freezes).
   - Queue 2 Workers when `pop_used = 3, cap = 4` → second order rejected until House finishes.
   - Destroy AI TC → `VICTORY`; destroy both TCs same frame → `DEFEAT`. Restart 3× → clean state reset, zero errors in `game_get_logs`.
