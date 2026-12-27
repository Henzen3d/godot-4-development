---
blueprint: brick-breaker
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/spawning-and-difficulty.md]
---

# Brick Breaker (Paddle & Ball Arcade)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Classic brick-breaking arena with mouse/keyboard/gamepad paddle, angled paddle-bounce control, 3+ handcrafted level patterns, multi-HP armored bricks + unbreakable bricks (excluded from clear count!), 3 power-ups (widen paddle, multi-ball, slow ball or laser), lives, score multiplier combo, pause, victory/game over, clean restart.
- **Non-goals:** Level editor suite, online multiplayer, 100 campaign stages.
- **Definition of Done:**
  1. Ball never enters an infinite horizontal/vertical bounce loop.
  2. Multi-ball loses a life **only** when the **last** active ball exits the bottom.
  3. Level clears strictly when all *breakable* bricks are destroyed (ignoring indestructible blocks).
  4. Fast balls never tunnel through thin paddle or bricks.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, score, combo, lives, level index, active balls
├── Walls (StaticBody2D)              # Top, Left, Right bounds (physics layer 1)
├── Paddle (CharacterBody2D)          # Clamped horizontal movement, VisualRoot
├── BricksContainer (Node2D)          # Brick nodes generated from level pattern data
├── BallsContainer (Node2D)           # 1+ active ball nodes (launched from paddle on serve)
├── PowerupsContainer (Node2D)        # Falling pickup Area2Ds
├── LoseZone (Area2D)                 # Bottom boundary below paddle
└── UI (CanvasLayer)                  # Score, Combo, Lives, Level, Title/Pause/End
```

- **Physics choice:** Prefer **explicit kinematic `move_and_collide(velocity * delta)`** on `Ball` (`CharacterBody2D`) rather than bouncy `RigidBody2D` — gives exact deterministic angle control, zero energy drift, and zero tunneling!

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Mouse / Gamepad |
|---|---|---|
| `move_left` / `move_right` | A/D, Left/Right | Mouse X / Left Stick / D-pad |
| `launch_ball` | Space, Up | Left Click / A |
| `pause` | Escape, P | Start |

### Paddle Reflection Formula (Deterministic & Fun)

```gdscript
# hit_ratio in [-1.0, +1.0] based on contact X relative to paddle center.
var hit_ratio: float = clampf((ball.global_position.x - paddle.global_position.x) / (paddle_width * 0.5), -1.0, 1.0)
var max_angle: float = deg_to_rad(62.0) # Never allow near-horizontal infinite loops!
var angle: float = hit_ratio * max_angle
var new_dir := Vector2(sin(angle), -cos(angle)).normalized()
ball.velocity = new_dir * ball.speed
```

- **Anti-stuck guard:** After any wall/brick bounce, if `abs(velocity.y) < min_vertical_speed` (e.g., `< 18%` of `speed`), nudge `velocity.y` away from `0` and re-normalize to `speed`.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Ball slows down or speeds up uncontrollably | Using default `RigidBody2D` bounce/friction | Use `CharacterBody2D` + `move_and_collide()` and explicitly re-normalize `velocity = dir * speed` every bounce |
| Infinite horizontal bouncing forever | Allowing `±89°` bounce angle | Clamp paddle angle to `±62°` + enforce minimum `abs(dir.y) >= 0.2` after bounces |
| Ball tunnels through paddle/bricks | Moving ball too far per frame at high speed | Use `move_and_collide(velocity * delta)` in `_physics_process` + cap `max_speed` |
| Level never clears with indestructible bricks | Checking `BricksContainer.get_child_count() == 0` | Maintain explicit `breakable_bricks_left: int` counter |
| Losing 1 ball in multi-ball ends the round | Decrementing lives per ball exit | Decrement life only when `active_balls.is_empty()` |

## 4. Game Feel / Juice / Camera

- Brief paddle squash + flash on ball impact; brick hit flash + shard particle burst scaled by brick color.
- Rising combo pitch chime on consecutive brick hits without touching the paddle.
- Tiny micro-hitstop (0.025 s) + subtle shake on armored brick break or life lost.
- Ball trail (`Line2D` of last 8–10 positions) subtly fading out.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `level`, `score`, `lives`, `combo`, `breakable_bricks_left`, `active_balls`, `paddle_x`, `ball_speed`.
- Persist `high_score` and `best_level` in `user://brick_breaker_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Ball start / max speed | `380 px/s` / `660 px/s` | `+12 px/s` per brick batch or level |
| Paddle width (default/wide) | `128 px` / `192 px` | Power-up lasts `12 s` |
| Max angle | `62°` | Anti-stuck `abs(dir.y) >= 0.2` |
| Power-up drop chance | `18%` per broken brick | Seeded RNG |

## 7. Asset Upgrade Path

- Replace colored brick rectangles / capsule paddle with beveled sprites inside `VisualRoot` keeping `CollisionShape2D` dimensions synchronized to brick/paddle config constants.

## 8. Acceptance Scenarios & Validation

1. **Physics invariants:**
   - Launch ball, collide center of paddle vs. edge of paddle → edge bounce angle significantly steeper while staying `<= 62°`.
   - Force near-horizontal velocity → anti-stuck guard enforces vertical component.
   - Multi-ball active (`2` balls): drop 1 into `LoseZone` → `lives` unchanged; drop last ball → `lives` decrements by `1`.
2. **Level clear & restart:**
   - Break final breakable brick with indestructible brick remaining → advances level / triggers `VICTORY`.
   - Restart 3× → score `0`, lives `3`, level `1`, single ball docked on paddle.
