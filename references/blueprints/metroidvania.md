---
blueprint: metroidvania
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md, references/patterns/precision-mobility.md]
---

# Metroidvania (Interconnected Exploration Vertical Slice)

Archetype featuring interconnected rooms, crisp melee combat with downward pogo, ability-gated backtracking, save benches, and a minimap (*Hollow Knight*-style structural mechanics). **Scope strictly to a vertical slice** — do not attempt a 50-room commercial game in one pass.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Vertical slice (M1 → M2 gated):**
  - **M1 (Core Loop):** 4 interconnected rooms (Hub, East Combat Corridor, West Ability Shrine, Locked Upper/Far Boss Chamber), room transitions with `Camera2D` limits, crisp melee slash (4-directional: left/right/up/down-pogo), 1 enemy archetype, 1 save/heal bench (persists respawn room + unlocks), HUD masks/HP + energy/soul meter.
  - **M2 (Progression Gate & Boss):** 1 unlockable movement ability (e.g., **Air Dash** or **Wall Jump** using `precision-mobility.md`) gating access to the Boss Chamber, persistent world-state flags (ability unlocked, gate opened, boss defeated), mini-map showing visited rooms, 1 multi-pattern mini-boss, victory end state.
- **Non-goals:** 30+ rooms, charm inventory of 40 items, currency corpse-run shop, full branching narrative.
- **Definition of Done:**
  1. Player cannot reach the Boss Chamber before unlocking the movement ability; after unlocking and returning, the path opens cleanly.
  2. Dying respawns at the last visited Save Bench with **world progression preserved** (unlocked ability stays unlocked, opened gates stay open, defeated boss stays defeated).
  3. Reloading a saved run restores room, bench spawn, unlocked abilities, and visited map cells.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # Persistent WorldState, RoomManager, save/load, fade transition
├── CurrentRoom (Node2D)            # Exactly 1 room scene mounted at a time
│   └── Room_Hub (Node2D)
│       ├── TileMapLayer (4.3+)     # Terrain + breakable walls + spike hazards
│       ├── Doors (Node2D)          # DoorTrigger Area2D -> { target_room, target_door_id }
│       ├── Entities (Node2D)       # Enemies, SaveBench, AbilityPickup, AbilityGate, Boss
│       └── CameraBounds (ReferenceRect)
├── Player (CharacterBody2D)        # Persists across rooms! (Base + precision-mobility overlay)
│   ├── VisualRoot (Node2D)
│   ├── Hurtbox (Area2D)            # Layer 7
│   └── MeleeSlash (Area2D)         # Layer 4 (repositioned for L/R/Up/Down-Pogo!)
├── Camera2D                        # Clamped strictly to active room's CameraBounds
└── UI (CanvasLayer)                # HP masks, Energy/Focus gauge, MiniMap overlay, Pause, Save toast
```

- **`WorldState` (single source of truth):** `unlocked_abilities: Dictionary`, `opened_gates: Dictionary`, `defeated_bosses: Dictionary`, `visited_rooms: Dictionary`, `last_bench: Dictionary` (`{ "room_path": String, "marker_name": String }` — JSON-safe, never store raw `Vector2`!). Never store progression only inside a room scene — rooms get freed on transition!

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_left/right/up/down` | WASD / Arrows | Left Stick / D-pad |
| `jump` | Space / Z | A / Cross |
| `attack` | J / X | X / Square |
| `dash` *(unlocked)* | Shift / K | RT / RB |
| `heal` *(hold w/ energy)* | F / C | B / Circle |
| `map` | Tab / M | Select / View |
| `pause` | Escape | Start |

### Melee Slash + Pogo Contract

- On `attack`: read held vertical direction (`up` → overhead slash, `down` while airborne → **downward pogo slash**, otherwise horizontal facing slash).
- On downward hit against an enemy or pogoable spike: call `on_pogo_hit(target_is_hazard)` from `references/patterns/precision-mobility.md` (upward bounce + refresh air dash + 0.04 s hitstop + gain energy).
- On horizontal hit against an enemy: apply crisp knockback to the enemy **and** tiny recoil nudge to the player + gain energy.

### Room Transition Protocol

```text
DoorTrigger.body_entered (guard _is_transitioning)
  -> Fade out (0.15 s), lock player input
  -> Free previous room, instantiate target_room
  -> Find matching target_door_id spawn marker, place player `40+ px` clear of the trigger
  -> Record `last_entry_door_id` and ignore that trigger until `body_exited` (plus `0.2 s` grace)
  -> Update Camera2D.limit_* to new room bounds + snap camera
  -> Mark room visited in WorldState
  -> Fade in (0.15 s), unlock input, preserve carry momentum if vertical jump door
```

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Infinite room-transition ping-pong loop | Spawning player directly inside destination `DoorTrigger` | Place spawn marker `40+ px` clear of the trigger + guard with `_is_transitioning` and exit cooldown |
| Ability/gate resets when returning to a room | Storing flags inside room script nodes | Store ALL progression flags in `Main.world_state` (`Dictionary`) and read them in room `_ready()` |
| Player spawns at wrong coords on bench respawn | Using room-local coords from a different room | Store `{room_path, marker_name}` in `WorldState` and resolve marker after loading the bench room |
| Downward pogo off spikes damages player | Hurtbox fires on same frame as pogo hit | Follow priority rule in `precision-mobility.md` (suppress hazard hit for ~0.08 s on successful pogo) |
| Save/Load corrupts state or keeps old defeated boss | Loading without clearing live room/entities | Apply loaded `WorldState` *before* reloading the target bench room |

## 4. Game Feel / Juice / Camera

- Crisp slash arc VFX + tiny directional screen shake + brief hitstop (`0.045 s`) on melee hits and boss stagger.
- Bench rest: gentle glowing aura, full HP restore, subtle chime, brief `"Progress Saved"` toast.
- Room atmosphere tint shifts subtly per zone (Hub = cool stone, Shrine = warm amber, Boss = tense crimson) while keeping strong foreground/background contrast.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Save full `WorldState` (`version: 1`) at benches to `user://metroidvania_save.json` (respect `--no-save`).
- MiniMap panel shows visited rooms as connected rectangles with current-room pulse and bench/shrine icons (unvisited rooms stay hidden).
- `get_debug_state()` returns: `state`, `current_room`, `player_pos`, `hp`, `energy`, `unlocked_abilities`, `visited_rooms_count`, `boss_defeated`, `last_bench_room`.

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Note |
|---|---|---|
| Player HP / Energy | `5` masks / `100` max energy | Hit grants `+18` energy; heal costs `33` |
| Melee cooldown / active | `0.26 s` / `0.10 s` | Responsive, prevents spam-locking |
| Boss HP | `18–25` melee hits | 2–3 distinct telegraphed attacks |
| Room count (slice) | `4` rooms | Verify all gates mathematically against jump/dash reach |

## 7. Asset Upgrade Path

- Mount animated character/enemy sheets inside `VisualRoot`, swap `TileSet` atlas textures keeping physics layers intact, and swap procedural slash polygons for animated swipe sprites.

## 8. Acceptance Scenarios & Validation

1. **World-state & gating test:**
   - Start new run → enter East/West doors (no ping-pong loop, `visited_rooms` increments).
   - Attempt to cross ability gap before Shrine → unreachable. Pick up ability at Shrine → `unlocked_abilities` updates; cross gap into Boss Chamber successfully.
2. **Death & persistence:**
   - Rest at Hub bench, unlock ability, die to enemy/hazard → respawns at Hub bench with full HP and **ability still unlocked**.
   - Save/reload round-trip restores `last_bench_room`, `unlocked_abilities`, and `visited_rooms`.
3. **Combat & pogo:**
   - Perform airborne downward slash over enemy/spike → bounces upward (`velocity.y < 0`) with zero damage taken on pogo frame.
   - Restart / New Game clears `WorldState` completely (3× clean restart check).
