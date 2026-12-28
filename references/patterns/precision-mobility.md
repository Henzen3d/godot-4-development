---
pattern: precision-mobility
engine_min: "4.3"
tested_with: "4.8"
---

# Precision Mobility Pattern

Attachable 2D movement overlay for `references/blueprints/platformer-2d.md` and `references/blueprints/metroidvania.md`. Implements tight ninja/action mobility (wall slide/jump, air dash, pogo/cloudstep bounce, grapple hook, corner correction) **without duplicating** the base platformer controller.

## 1. Movement State Priority

Resolve active states in strict order inside `_physics_process(delta)`:

```text
HITSTUN -> DASH -> GRAPPLE -> WALL_SLIDE -> AIR / GROUND
```

Store timers (not frame counters) for all windows: `dash_timer`, `dash_cooldown`, `wall_jump_lock_timer`, `coyote_timer`, `jump_buffer_timer`, `pogo_cooldown`.

## 2. Core Mechanics & Tuning Defaults

| Mechanic | Typical Tuning | Key Rule |
|---|---|---|
| **Base Run / Gravity / Fall** | `max_run_speed = 260 px/s`, `gravity = 1650 px/s²`, `max_fall = 720 px/s` | Base ledge `coyote = 0.11 s`, `jump_buffer = 0.12 s`, `hitstun = 0.25 s` |
| **Wall Slide** | `max_fall = 120 px/s` | Require pushing toward wall + `is_on_wall_only()` + falling (`velocity.y > 0`) |
| **Wall Jump** | `vx = wall_normal.x * 320`, `vy = -440`, `lock = 0.12 s` | Brief horizontal input lock prevents snapping straight back onto the wall; allow wall-coyote grace (`0.10 s`) |
| **Air Dash** | `speed = 700 px/s`, `duration = 0.14 s`, `cooldown = 0.35 s` | Set **`velocity.y = 0.0` on dash enter** and zero gravity during dash; 1 air charge reset on floor, pogo/cloudstep hit, or pickup |
| **Pogo / Cloudstep Bounce** | `vy = -420 px/s` (downward swing/hit) | On hitting an enemy, spike, lantern, or orb while airborne: reset `air_jump` and `air_dash` charges + play crisp 0.04 s hitstop |
| **Grapple / Chain Hook** | `range = 240 px`, `pull_speed = 780 px/s` | Target dedicated `Area2D` anchors in group `&"grapple_point"`; allow jump-cancel to preserve exit momentum |
| **Corner Correction** | `nudge = 6–10 px` | When rising (`vy < 0`) and clipping only the outer few pixels of a ceiling corner, slide horizontally past the edge instead of killing the jump |

## 3. Cloudstep / Pogo Refresh Invariant

This single mechanic defines the feel of acrobatic ninja platformers and melee-pogo exploration games:

```gdscript
func on_pogo_hit(target_is_hazard: bool) -> void:
	velocity.y = -pogo_bounce_speed
	_air_jumps_left = max_air_jumps
	_dash_charges = max_dash_charges
	_coyote_timer = 0.0
	if target_is_hazard:
		_brief_pogo_iframes() # Prevent taking spike damage on the same frame
	pogo_triggered.emit()
```

- **Priority trap:** never rely on cross-node signal order between attack hitbox and player hurtbox! Set an explicit `pogo_grace_timer = 0.06` (`0.06–0.08 s`) inside `on_pogo_hit()` and check it in the player hurtbox before applying damage.
- **Momentum preservation:** after a dash or grapple ends, blend horizontal speed toward `max_run_speed` using air deceleration rather than hard-clamping to `max_run_speed` in 1 frame — preserving boost jumps feels rewarding.

## 4. Camera & Room Transitions

- Use look-ahead offset in facing direction (`lerp`) and deadzone/drag margins so micro-adjustments do not jitter the camera.
- During room transitions: temporarily pause player physics input, preserve exit velocity direction if vertical/horizontal carry-through is intended, swap room bounds (`Camera2D.limit_*`), fade or slide (0.15–0.25 s), then resume.
- Re-lock camera limits on every respawn and restart.

## 5. Common LLM Pitfalls

- Allowing infinite wall-climb on a single vertical wall by refreshing jump/dash immediately without `wall_jump_lock_timer` or minimum push-off.
- Leaving `gravity` active during `DASH`, producing a drooping arc instead of a crisp horizontal line.
- Forgetting to reset `_dash_charges`, `_air_jumps_left`, or `wall_jump_lock_timer` on death/respawn.
- Scaling a sprite by `scale.x = -1` on the physics root instead of flipping only `VisualRoot` (inverts raycasts/offsets).
