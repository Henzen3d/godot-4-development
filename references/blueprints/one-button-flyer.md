---
blueprint: one-button-flyer
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/spawning-and-difficulty.md]
---

# One-Button Arcade Flyer

Compact single-input endless flyer (*Flappy Bird*-style mechanics). **Use an original theme, title, character silhouette, and audio.**

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Ready/Title hover state → Playing on first flap → Paused → Game Over (crash beat + medal tier + high score + instant retry), pooled scrolling pillar pairs, parallax sky/ground, forgiving hitbox (smaller than visual sprite!), crisp rotation-by-velocity feel, score trigger strictly once per pair, zero-asset boot.
- **Non-goals:** Shop/skins economy, online leaderboards, multi-world campaigns.
- **Definition of Done:**
  1. Every obstacle gap is mathematically passable (`gap_height >= 3.8 * player_collider_diameter`) and clamped within visible safe bounds.
  2. Each obstacle pair awards **exactly +1** score.
  3. First tap transitions cleanly from `READY` into `PLAYING` with an immediate upward flap (never dropping straight to death!).

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState (READY/PLAYING/PAUSED/GAME_OVER), score, best
├── ParallaxBg (Parallax2D, 4.3+)     # Distant clouds/hills scrolling slower than ground
├── ObstaclesPool (Node2D)            # Recycled pillar pairs (top/bottom Solid + ScoreZone Area2D)
├── Ground (Node2D / Area2D)          # Scrolling floor strip + kill collider
├── Player (CharacterBody2D / Area2D) # Fixed X, vertical gravity + flap impulse, VisualRoot tilt
│   ├── VisualRoot (Node2D)           # Sprite/polygon rotates smoothly with velocity.y
│   └── CollisionShape2D              # Slightly smaller forgiving circle (~75% of visual!)
└── UI (CanvasLayer)                  # Centered Score, Medal/Best card, Tap prompt, Retry
```

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Mouse / Touch / Gamepad |
|---|---|---|
| `flap` | Space, Up, W | Left Click / Tap / A |
| `pause` | Escape, P | Start |

### Physics & Scoring Rules

- Apply gravity strictly in `_physics_process(delta)` (`velocity.y = minf(velocity.y + gravity * delta, max_fall_speed)`).
- On `flap`: set `velocity.y = flap_velocity` (fixed crisp impulse, *not* additive!).
- Keep `ScoreZone` (`Area2D`) with a `scored: bool = false` flag reset in `reset_for_pool()`; award `+1` only when `not scored` and `state == PLAYING`.
- Clamp top ceiling so player cannot fly *over* the pillars to cheat!

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Unfair pixel-edge deaths | Visual bounding box used as hitbox | Shrink `CollisionShape2D` radius to ~75% of visual art |
| Double scoring on one pillar pair | Missing `scored` guard on `ScoreZone` | Reset `scored = false` in `reset_for_pool()`, flip `true` immediately on pass |
| Flying above screen skips every obstacle | Missing ceiling clamp | Clamp `player.position.y >= top_margin` (stop upward velocity) |
| First tap does nothing or drops straight down | Consuming flap input only to close menu | Let first `flap` transition `READY → PLAYING` AND apply flap impulse simultaneously |
| Pillars spawn impossibly high/low | Unclamped random Y center | Clamp gap center within `[top_margin + gap*0.5 + 40, ground_y - gap*0.5 - 40]` |

## 4. Game Feel / Juice / Camera

- Tilt `VisualRoot.rotation` smoothly upward on flap (`-25°`) and nose-dive gradually while falling (up to `+75°`).
- Subtle wing-beat/bob idle animation in `READY`, tiny puff particle on flap, white impact flash + short shake + tumble on crash before revealing scoreboard (`0.35 s`).
- Medals at score thresholds (Bronze `10`, Silver `25`, Gold `50`, Platinum `100`).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `score`, `best_score`, `player_y`, `velocity_y`, `active_pairs`.
- Persist `best_score` in `user://flyer_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Gravity / Flap velocity | `1200 px/s²` / `-390 px/s` | Max fall `650 px/s` |
| Scroll speed | `180 px/s` | Optional ramp to `240 px/s` |
| Gap height | `165 px` (~4.5× collider) | Hard floor `135 px` |
| Pair spacing | `260 px` | Pool size `5–6` pairs |

## 7. Asset Upgrade Path

- Replace geometric flyer/pillars inside `VisualRoot` with original pixel/vector sprites while keeping the forgiving `CircleShape2D` and `ScoreZone` untouched.

## 8. Acceptance Scenarios & Validation

1. **Gap safety test (headless):** generate 500 obstacle pairs with seeded RNG → assert every gap is within safe Y bounds and `>= min_gap_height`.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=1`. Verify `player_y` rises on injected `flap`, falls afterward under gravity.
   - Let flyer hit ground → `state == "GAME_OVER"`. Restart 3× → `score == 0`, same start Y, zero runtime errors.
