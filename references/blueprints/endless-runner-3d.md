---
blueprint: endless-runner-3d
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/spawning-and-difficulty.md]
---

# 3D Endless Runner (Lane / Obstacle Course)

First 3D benchmark blueprint — deliberately lean, visually punchy, and designed from day one to swap primitive 3D geometry for `.glb` assets (e.g., Tripo 3D / Blender) with zero physics rewrites.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** 3-lane 3D endless track with procedural recycled chunks, crisp lane-switch lerp, jump + slide/roll (height-reduced collider), collectible coins, guaranteed-solvable obstacle patterns (low barrier = jump, high barrier = slide, tall wall = switch lane), progressive speed ramp with cap, score/distance/coin HUD, pause, game over, clean restart, keyboard + gamepad.
- **Non-goals:** Multi-biome story worlds, character shop, microtransactions, procedural skybox shader pack.
- **Definition of Done:**
  1. Every generated obstacle row leaves **at least 1 guaranteed passable lane** (validated by unit test over 1,000 generated rows!).
  2. Sliding shrinks/lowers the collider cleanly and resets safely when finished or interrupted by jump/crash.
  3. Replacing placeholder meshes inside `VisualRoot` with `.glb` models requires **zero** script or collider changes.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D)                         # Game state, speed ramp, distance/score, RNG
├── WorldEnvironment                  # Ambient + fog hiding chunk recycle horizon
├── DirectionalLight3D                # Key light with tuned shadow distance
├── TrackManager (Node3D)             # Ring-pool of recycled track segments moving/spawning ahead
├── Player (CharacterBody3D)          # Lane index (-1, 0, +1), jump/slide kinematics
│   ├── CollisionShape3D              # CapsuleShape3D (adjusted cleanly on slide)
│   ├── VisualRoot (Node3D)           # Mesh/GLB lives here ONLY (squash/lean/roll animations)
│   └── Hurtbox (Area3D)              # Layer 7 — detects obstacles (5) & coins (8)
├── Camera3D                          # Trailing chase cam with FOV speed ramp + shake
└── UI (CanvasLayer)                  # Score, Distance, Coins, Speed tier, Title/Pause/GameOver
```

- **Coordinate convention:** Track extends toward **`-Z`** (Godot forward!). Either move the player toward `-Z` (rebase origin every e.g. 500 m to prevent float jitter) OR keep the player near `Z = 0` and scroll pooled track chunks toward `+Z` (simpler & zero float-precision drift!). **Recommended default: scroll chunks toward `+Z` while player moves only in `X` (lanes) and `Y` (jump/slide).**

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `lane_left` / `lane_right` | A/D, Left/Right | D-pad / Left Stick |
| `jump` | Space, W, Up | A / Cross |
| `slide` | S, Down, Ctrl | B / Circle |
| `pause` | Escape, P | Start |

### Guaranteed-Solvable Pattern Rule

Never randomize each of the 3 lanes independently (can spawn 3 solid walls = impossible death!). Select from **authored pattern templates**:

```gdscript
# Each cell: EMPTY, COIN, LOW_JUMP (jump over), HIGH_SLIDE (slide under), WALL (must dodge)
const PATTERNS: Array = [
	["WALL", "EMPTY", "COIN"],
	["COIN", "WALL", "WALL"],
	["LOW_JUMP", "LOW_JUMP", "COIN"],
	["HIGH_SLIDE", "COIN", "HIGH_SLIDE"],
	["WALL", "LOW_JUMP", "HIGH_SLIDE"], # Every row has >= 1 passable lane!
]
```

- Validate spacing between consecutive obstacle rows as a function of **current speed and jump air time**, carrying **`last_row_z` across recycled chunks** (at max speed `36 m/s`, `36 * 0.62 * 1.15 = 25.67 m`, which **exceeds** one `20 m` chunk — so never generate rows independently per chunk!):
  `min_row_gap = maxf(base_gap_m, current_speed * jump_air_duration * 1.15)`.

### Player Kinematics, Slide Collider & Fast-Fall

- Defaults: `base_gap_m = 12.0`, `lane_switch_speed = 14.0`, `fast_fall_speed = 28.0`, `jump_height = 2.4 m`, `jump_air_duration = 0.62 s` (symmetric `gravity ≈ 49.95 m/s²`, `jump_velocity ≈ 15.48 m/s`).
- Lane transition: `position.x = lerpf(position.x, target_lane * lane_width, 1.0 - exp(-lane_switch_speed * delta))`.
- Allow **jump-buffer** (`0.12 s`) and **fast-fall** (pressing `slide` while airborne snaps `velocity.y = -fast_fall_speed` straight into a slide upon landing).
- **Godot 4.8 `CapsuleShape3D` trap:** default `radius = 0.5` clamps permanently to `0.45` when `height` drops to `0.9`! Use **`stand_radius = 0.4`**, assign `radius` **before** `height`, offset downward (`_col.position.y = _rest_offset.y - (stand_height - h) * 0.5`), and check ceiling clearance before restoring standing height.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Unbeatable wall across all 3 lanes | Independent random spawn per lane | Use authored pattern templates + unit test guaranteeing >= 1 passable option |
| Player floats far from `Z=0` causing jitter | Moving player infinitely toward `-Z` | Keep player at `Z=0` and scroll pooled track chunks toward `+Z` |
| Sliding shrinks capsule permanently or floats player | Default `radius=0.5` clamps to `0.45` at `height=0.9`; positive Y offset lifts bottom | Set `stand_radius = 0.4`, restore `radius` then `height`, offset `y = _rest_offset.y - (stand_height - h) * 0.5`, check ceiling clearance |
| Obstacle pops visibly at horizon | Track too short or no fog | Keep `6–8` active segments ahead + matching linear/exp `Environment.fog` |
| Jolt/Godot 3D collision mismatch | Using `4.6+` Jolt defaults with weird scaled static boxes | Never scale collision shapes non-uniformly; use explicit `BoxShape3D.size` |
| Double crash / coin pickup in 1 frame | Missing pool reset / active flag | Mark obstacle/coin `consumed = true` on trigger; reset in `reset_for_pool()` |

## 4. Game Feel / Juice / Camera

- Bank/lean `VisualRoot.rotation.z` dynamically during lane changes.
- Dynamic `Camera3D.fov` widening subtly with speed (`70° → 82°`) + crisp speed-line particles at high tiers.
- Rotating coins with bob animation, sparkle burst, and ascending chime pitch per consecutive coin streak.
- Micro-hitstop + camera shake + tumble/stop on collision before showing `GAME_OVER` (0.35 s beat feels much better than instant UI cut).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `score`, `distance`, `coins`, `speed`, `lane`, `is_jumping`, `is_sliding`, `active_chunks`.
- Persist `high_score` and `best_distance` in `user://runner3d_save.json` (`version: 1`).
- Keep lighting clean & readable even in low-end forward/compatibility renderers (soft directional light + hemisphere/ambient + subtle rim light).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Lane width | `2.6 m` (lanes at `-2.6, 0, +2.6`) | Fixed |
| Chunk length | `20 m` (`8` chunks pooled) | `160 m` visible runway |
| Start speed | `16 m/s` | Max `36 m/s` |
| Speed ramp | `+0.4 m/s` every `100 m` | Clamped to `36 m/s` |
| Jump height / air time | `2.4 m` / `0.62 s` | Low barrier height `1.2 m` |
| Slide duration | `0.65 s` | High barrier clearance `1.35 m` |

- **Chunk pooling mandatory:** never `queue_free()` / `instantiate()` track chunks while running; recycle tail chunk to front and call `reset_for_pool(pattern)`.

## 7. Asset Upgrade Path (Tripo 3D / Blender `.glb`)

```text
Player (CharacterBody3D)
├── CollisionShape3D          # Gameplay truth — NEVER replaced or scaled by art
└── VisualRoot (Node3D)       # Swap placeholder CapsuleMesh -> character.glb here
    └── Model.glb             # Orient facing -Z, feet at Y=0, AnimationPlayer clips: run/jump/slide/crash
```

- Same rule for obstacles, coins, and track side props: collision boxes remain fixed `BoxShape3D` primitives; `.glb` art mounts under `VisualRoot` with normalized scale and `Y=0` pivot.
- Document any external model licenses if shipping assets.

## 8. Acceptance Scenarios & Validation

1. **Pattern solvability test (headless):**
   - Generate 1,000 consecutive rows with seeded RNG → assert every row has >= 1 passable lane/action and respects `min_row_gap`.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=12`. Verify `state == "PLAYING"`, `lane == 0`, `speed > 0`.
   - Inject `lane_right` → `lane == 1`; `lane_left` twice → `lane == -1`; `lane_left` again → stays clamped at `-1`.
   - Inject `jump` → `is_jumping == true` then lands cleanly. Inject `slide` → `is_sliding == true` then restores collider height.
   - Verify 3 restarts reset `distance`, `coins`, `speed`, and `active_chunks` cleanly with zero errors.
   - Capture screenshots showing track readability, jump arc, and `GAME_OVER`.
