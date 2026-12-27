---
blueprint: rts-vertical-slice
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/pathfinding-and-navigation.md, references/patterns/combat-and-damage.md]
---

# Real-Time Strategy (Base-Building & Gathering Vertical Slice)

Archetype inspired by classic resource-gathering real-time strategy (*Age of Empires*-style loop). **RTS is a massive genre — strictly ship a milestone-gated vertical slice**, never promise a full campaign/tech-tree in one pass.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Milestone M1 (Core RTS Loop — Required):**
  - 1 compact map (3D top-down angled OR 2D isometric/top-down — default **2D top-down or simple 3D diorama** for speed/clarity), 1 faction (mirrored player vs. AI colors), **2 resources** (e.g., Wood + Gold — or 1 resource first if user asks minimal), **2–3 unit types** (Worker/Gatherer, Soldier/Melee, optional Archer/Ranged), **2–3 buildings** (Town Center, Barracks, House/Supply), box/click unit selection, right-click move/gather/attack commands, unit training queue, worker gather-return-deposit loop, simple scripted enemy AI (gathers, trains small wave, attacks), victory/defeat when enemy/player Town Center falls.
- **Milestone M2 (Optional Polish — Only After M1 Passes):**
  - Basic fog-of-war grid mask (unexplored/shrouded/visible), mini-map click-to-pan, control groups (`Ctrl+1..3`).
- **Non-goals:** Tech ages/trees, walls/gates, naval combat, multiplayer lockstep, formations AI.
- **Definition of Done:**
  1. Workers reliably cycle `MOVE_TO_NODE -> HARVEST -> RETURN_TO_TC -> DEPOSIT -> REPEAT` even after a resource node depletes (auto-seeking nearest remaining node of same type).
  2. Box selection selects only **player-owned units** inside screen-space rect, and right-clicking ground spreads units into formation offsets (never stacking on 1 pixel).
  3. Destroying the enemy Town Center triggers `VICTORY` cleanly; restarting resets economy, buildings, units, and AI state.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D / Node2D)                # GameState, match clock, economy per team (0=Player, 1=AI)
├── Map (NavigationRegion3D/2D)       # Terrain, baked navmesh (or AStarGrid2D), resource nodes
├── CameraRig (Node3D / Node2D)       # Edge/WASD pan, wheel zoom, clamped strictly to map bounds
├── SelectionController (Node)        # Left-click/drag box select, right-click context command
├── BuildingsContainer (Node)         # TownCenter, Barracks, House (team_id, train queue, rally point)
├── UnitsContainer (Node)             # Worker, Soldier, Archer (team_id, state machine, NavAgent)
├── ProjectilesContainer (Node)       # Arrows/bolts if ranged unit present
├── SimpleAI (Node)                   # Periodic decision tick (1–2 s) for team 1
└── UI (CanvasLayer)                  # Resource bar, Pop cap, Selection panel (train/build buttons),
                                      # SelectionBoxDraw (Control), EndOverlay
```

- **Decoupled team economy:** Store resources in `economies: Array[Dictionary]` indexed by `team_id` (`0` player, `1` AI) so player and AI share the **exact same** building cost, supply cap, and unit-production logic!

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard / Mouse |
|---|---|
| `cam_left/right/up/down` | WASD / Arrow Keys |
| `select` (drag box / single) | Left Mouse |
| `command` (context move/gather/attack) | Right Mouse |
| `cam_zoom_in/out` | Mouse Wheel |
| `cancel` | Escape / Right-Click during build placement |
| `pause` | P |

### Unit State Machine (`Worker` & `Combat`)

- **Worker:** `IDLE -> MOVE_TO_RESOURCE -> GATHER (interval timer) -> RETURN_TO_DROPOFF -> DEPOSIT -> loop`. On node depletion: search nearest valid node of matching resource type; if none, return to `IDLE`.
- **Combat:** `IDLE (auto-acquire nearby enemy in aggro radius) -> MOVE_TO_TARGET -> ATTACK (cooldown) -> CHASE / RETURN`. Explicit right-click `MOVE` overrides aggro until arrival.
- **Context right-click priority:** Enemy unit/building → `ATTACK`; Resource node (workers selected) → `GATHER`; Allied damaged building (optional) → `REPAIR`; Walkable ground → `MOVE` (with spiral/grid formation offsets!).
- **Selection Box:** Track drag start/end in **screen coordinates** (`Control._draw()`), convert units via `camera.unproject_position()` (3D) or `get_canvas_transform()` (2D) so camera zoom/pan never breaks box selection!

### Simple AI Script (No ML Needed)

Run every `1.5 s` (never every frame!):
1. Assign idle workers to nearest Wood/Gold node.
2. If workers < target (e.g., `5`) and Town Center idle and can afford → train Worker.
3. If no Barracks and can afford → place Barracks near Town Center (clear spot check).
4. Train Soldiers up to wave size (`4–6`), then issue `ATTACK_MOVE` toward player Town Center.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Selected units collapse onto the exact same pixel | Sending identical target pos to whole group | Assign grid/spiral offset slots + soft separation (`pathfinding-and-navigation.md`) |
| Building placement overlaps units or goes off-map | Missing footprint validity check | Verify inside map bounds + no overlapping building/resource collider before deducting resources |
| Workers freeze forever after a tree/gold mine empties | Stale reference to freed resource node | Check `is_instance_valid(res_node)` and auto-find nearest remaining node of same type |
| Clicking HUD "Train Unit" deselects or issues a move order | World click handler consumes UI clicks | Handle world input in `_unhandled_input` + check `gui_get_hovered_control() == null` |
| Box selection misses units when zoomed/panned | Mixing world coords with screen drag rect | Compare normalized screen-space `Rect2` against projected unit screen positions |
| Supply/resource race between UI and AI | Duplicated hardcoded deduction logic | Centralize `try_spend(team_id, cost) -> bool` and `can_train(team_id, def) -> bool` |

## 4. Game Feel / Juice / Camera

- Crisp green selection rings under selected units, floating context-command pulse (move arrow / red attack ping / gold gather ping) on right-click.
- Subtle hit flash, HP bars shown when selected or damaged, building construction progress bar, train queue progress icon.
- Distinct silhouettes + team accent colors + shapes/banners (color-independent readability!).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `match_time`, `player_wood`, `player_gold`, `player_units`, `player_buildings`, `ai_units`, `ai_buildings`, `selected_count`, `player_tc_hp`, `ai_tc_hp`.
- Persist `wins`, `best_time`, and camera pan speed in `user://rts_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Note |
|---|---|---|
| Starting economy | `200 Wood, 100 Gold` | 3 Workers + 1 Town Center |
| Pop cap | `4` base + `5` per House (max `30`) | Keeps slice brisk |
| Worker carry / time | `10` per `2.0 s` harvest | Readable gather loop |
| Soldier cost / HP / dmg | `60 Wood, 20 Gold` / `60 HP` / `8 dmg` | Clear combat pacing |
| Budgets | `<= 30` units/team, AI tick `1.5 s` | Smooth 60 FPS |

## 7. Asset Upgrade Path (Tripo 3D / Blender `.glb`)

- Mount unit and building `.glb` models inside `VisualRoot` keeping selection rings, collision radii, and `NavigationAgent` radii separate. Swap primitive cubes/cylinders for stylized medieval/sci-fi assets with zero economy or AI changes.

## 8. Acceptance Scenarios & Validation

1. **M1 Gameplay playtest (runtime/MCP):**
   - Launch with `--autostart --seed=11`. Verify `player_units >= 3`, `ai_units >= 3`, both Town Centers alive.
   - Select worker, right-click resource node → verify `player_wood` or `player_gold` increases after harvest cycle.
   - Train 1 unit at Town Center → verify resources deducted and unit spawns at rally point when timer finishes.
   - Place Barracks → verify valid placement check deducts cost and spawns building.
   - Destroy AI Town Center (debug or combat) → `VICTORY`. Restart 3× → clean state reset, zero errors.
