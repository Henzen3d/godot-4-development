---
blueprint: platformer-2d
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md]
---

# Classic 2D Platformer (Base Foundation)

Base platformer blueprint covering responsive physics, `TileMapLayer`, camera, enemies, collectibles, checkpoints, and level completion. **To build an acrobatic ninja platformer (*The Messenger*-style), also load [`references/patterns/precision-mobility.md`](../patterns/precision-mobility.md)** rather than duplicating this controller.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** 2 short handcrafted levels (or 1 multi-screen stage + goal), responsive `CharacterBody2D` movement (acceleration, variable jump height, coyote time, jump buffer), 1 patrol enemy (stompable), hazards (spikes), collectible coins, 1 checkpoint, HUD, pause, game over, victory, clean restart, keyboard + gamepad.
- **Non-goals (default):** Inventory/RPG stats, crafting, dialogue trees, procedurally generated levels, online co-op.
- **Definition of Done:**
  1. Coyote time & jump buffer demonstrably succeed in automated/runtime tests.
  2. Holding jump vs. tapping jump yields visibly different apex heights.
  3. Respawn restores player at last checkpoint (or level start) with full camera limit alignment and zero stuck timers/velocity.
  4. Level completes cleanly with `VICTORY` screen and clean `RETRY` / `NEXT LEVEL`.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # Game state, score/coins, lives/HP, level loader
├── LevelContainer (Node2D)         # Swaps level scenes (Level01.tscn, Level02.tscn)
│   └── Level01 (Node2D)
│       ├── ParallaxBackground / Parallax2D (4.3+)
│       ├── TileMapLayer (4.3+)     # Terrain + physics collision layer 1
│       ├── Entities (Node2D)       # Player spawn marker, Enemies, Coins, Checkpoints, Goal
│       └── CameraBounds (ReferenceRect)
├── Player (CharacterBody2D)        # Movement controller, coyote/buffer, VisualRoot decoupled
│   ├── CollisionShape2D            # Capsule/Rectangle (never scaled!)
│   ├── VisualRoot (Node2D)         # Flip scale.x here, squash-and-stretch tweens here
│   ├── Hurtbox (Area2D)            # Layer 7
│   └── StompHitbox (Area2D)        # Layer 4 (active only while falling vy > 0)
├── Camera2D                        # Follow player, smoothing, limit_*, shake offset
└── UI (CanvasLayer)                # HUD, Title, Pause, Game Over, Victory
```

- **State owner:** `Main` owns coins, score, current level, checkpoint position; `Player` owns kinematics and emits `died`, `damaged`, `coin_collected` (or level entity emits).
- Use `TileMapLayer` (Godot 4.3+ — do not use deprecated `TileMap`). See `references/physics-2d-3d.md` for slope and one-way platform settings.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_left` / `move_right` | A/D, Left/Right | D-pad / Left Stick |
| `jump` | Space, W, Up, Z | A / Cross |
| `pause` | Escape, P | Start |

### Physics Controller Essentials (Jump Formula)

Derive `jump_velocity` and `gravity` from **desired apex height & time to apex** so level gaps remain mathematically solvable:

```gdscript
# Compute once from @export targets (e.g., jump_height = 112.0, time_to_apex = 0.36).
var jump_gravity: float = (2.0 * jump_height) / (time_to_apex * time_to_apex)
var fall_gravity: float = jump_gravity * fall_gravity_multiplier # e.g. 1.5x snappier fall
var jump_velocity: float = -jump_gravity * time_to_apex
```

- In `_physics_process(delta)`:
  - Update `coyote_timer = coyote_time if is_on_floor() else maxf(0.0, coyote_timer - delta)`.
  - On `Input.is_action_just_pressed(&"jump")`, set `jump_buffer_timer = jump_buffer_time`; else decrement.
  - Trigger jump when `jump_buffer_timer > 0.0 and coyote_timer > 0.0`; zero both timers immediately.
  - Variable jump height: on `Input.is_action_just_released(&"jump")` while `velocity.y < 0.0`, multiply `velocity.y *= 0.5`.
  - Apply horizontal acceleration/friction with `move_toward(..., rate * delta)` (frame-rate independent).
  - Clamp terminal fall speed (`minf(velocity.y, max_fall_speed)`).
  - Optional overlay hook: delegate wall-slide, air dash, pogo, and grapple to `references/patterns/precision-mobility.md` if requested.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Unfair missed jumps at platform edges | Checking `is_on_floor()` directly on press | Implement coyote time (`0.10–0.12 s`) and jump buffer (`0.10–0.12 s`) |
| Floaty jump feel | Equal upward and downward gravity | Use 1.4–1.7× higher gravity when falling or jump button released |
| Player gets stuck on seam between flat tiles | Box `CollisionShape2D` catching tile edges | Use `CapsuleShape2D` or slightly rounded corners + consistent tile physics |
| Flipping `Player.scale.x = -1` breaks raycasts/stomp | Scaling root physics body | Flip only `VisualRoot.scale.x` |
| Stomp damages player simultaneously | Separate `Hurtbox` / `StompHitbox` callbacks have no guaranteed order | Route both into **one arbiter** `_on_enemy_contact(enemy)` guarded by an immediate `enemy.stomped` flag; stomp when `velocity.y > 20 and player_bottom < enemy_center`, bounce `-420 px/s` + `0.12 s` grace |
| Enemy walks off ledges / stuck on walls | Missing floor/wall detectors | Add `RayCast2D` ledge probe + `is_on_wall()` flip check |
| Fall-into-pit softlock | No kill-zone below level bounds | Place a `KillZone` (`Area2D`) below `Camera2D.limit_bottom` triggering damage/respawn |

## 4. Game Feel / Juice / Camera

- Squash-and-stretch tweens on `VisualRoot` for jump launch (`Vector2(0.8, 1.25)`) and landing (`Vector2(1.25, 0.78)`), resetting cleanly to `Vector2.ONE`.
- Dust puffs on run-turn, jump, and land; hitstop (0.04 s, `ignore_time_scale = true`) and bounce on enemy stomp.
- Coin pickup pop + chime with slight pitch variation (`AudioStreamRandomizer`).
- Camera: horizontal look-ahead (`lerp`), soft vertical damping, clamped strictly to level `CameraBounds`.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Expose `get_debug_state()` returning `state`, `level`, `player_pos`, `velocity`, `on_floor`, `coyote_timer`, `hp`, `coins`, `checkpoint`.
- Persist unlocked level index and best coins/time in `user://platformer_save.json` (`version: 1`).
- Ensure `CollisionLayer` names are set in `project.godot` (`1: world`, `2: player`, `3: enemy`, `4: player_hitbox`, `5: enemy_hitbox`, `6: enemy_hurtbox`, `7: player_hurtbox`, `8: pickup`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Note |
|---|---|---|
| `max_run_speed` | `260 px/s` | Tile size 32 px ≈ 8 tiles/s |
| `ground_accel` / `friction` | `1800` / `2200 px/s²` | Crisp start & stop |
| `air_accel` / `friction` | `1200` / `400 px/s²` | Controlled air steer |
| `jump_height` / `time_to_apex` | `112 px` (~3.5 tiles) / `0.36 s` | Verify all gaps <= 80% max reach |
| `coyote_time` / `jump_buffer` | `0.11 s` / `0.12 s` | Forgiving feel |
| `max_fall_speed` | `720 px/s` | Prevents tunneling |
| Combat defaults | Player `100 HP`, contact `20`, spikes `25`, i-frames `0.8 s` | Enemy `30 HP`, patrol `60 px/s`, stomp `-420 px/s` |

## 7. Asset Upgrade Path

- Replace placeholder `Polygon2D`/`ColorRect` inside `VisualRoot` with `AnimatedSprite2D` (`SpriteFrames` clips: `idle`, `run`, `jump`, `fall`, `hurt`). Keep `CollisionShape2D` unchanged on `Player` root.
- Swap `TileSet` atlas textures without altering physics layer polygons.

## 8. Acceptance Scenarios & Validation

1. **Physics & feel:**
   - Launch with `--autostart`. Verify `on_floor == true` after settling.
   - Inject short `jump` tap (50 ms) vs. long hold (350 ms) → long jump apex is noticeably higher.
   - Run off a ledge and press `jump` within `0.08 s` → jump still executes (coyote time verified).
2. **Stomp & respawn:**
   - Drop onto enemy from above → enemy defeated, player bounces upward (`velocity.y < 0`), player HP unchanged.
   - Touch spike/kill-zone → player loses HP or respawns at checkpoint with clean velocity (`Vector2.ZERO`).
3. **Lifecycle:**
   - Reach goal → `VICTORY` state; restart 3× → coins reset to 0, checkpoint resets, zero runtime errors in `game_get_logs`.
   - Capture screenshots of `PLAYING` (mid-jump) and `LEVEL_COMPLETE`.
