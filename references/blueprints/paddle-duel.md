---
blueprint: paddle-duel
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md]
---

# Paddle Duel (Classic 2-Player / AI Rally)

Compact symmetrical paddle rally (*Pong*-style mechanics). **Use an original title, visual theme, and audio.**

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** 1vAI (with difficulty selector: Easy/Normal/Hard) **and** local 2-player mode, first-to-N scoring (e.g., `7`), crisp angled paddle deflection, rally speed ramp with cap, brief serve countdown pointing toward receiver, hitstop/flash juice, pause, rematch, clean restart.
- **Non-goals:** Online rollback netcode, tournament brackets, complex story campaign.
- **Definition of Done:**
  1. Ball never escapes top/bottom walls or tunnels through either paddle at max rally speed.
  2. AI tracks ball with bounded reaction speed & slight error margin (beatable, never robotic wall-hack!).
  3. Match ends cleanly at target score and rematch resets both scores and ball serve.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, scores [p1, p2], mode (PvAI / PvP), serve logic
├── Court (Node2D)                    # Center dashed line, top/bottom solid walls
├── LeftPaddle (CharacterBody2D)      # Player 1 (W/S)
├── RightPaddle (CharacterBody2D)     # Player 2 (Up/Down) OR AI controller
├── Ball (CharacterBody2D)            # Kinematic move_and_collide(), speed ramp, trail Line2D
├── GoalLeft / GoalRight (Area2D)     # Detect point scored
└── UI (CanvasLayer)                  # Scoreboard, Serve indicator, Mode toggle, End/Rematch
```

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | P1 | P2 (PvP) | Gamepad |
|---|---|---|---|
| Move up / down | W / S | Up / Down | Left Stick / D-pad |
| `pause` | Escape, P | — | Start |

### Rally Deflection & AI

- Reflect ball using hit offset ratio along paddle height (`clampf((ball.y - paddle.y) / (paddle_h * 0.5), -1.0, 1.0) * deg_to_rad(55.0)`).
- Bump ball speed by `+25 px/s` per paddle hit, clamped to `max_speed` (`820 px/s`).
- **Beatable AI:** update target Y with a **max move speed** scaled by difficulty (`0.65× / 0.85× / 1.05×` player paddle speed) and add small vertical aim jitter when the ball moves away or approaches slowly — return lazily toward court center after striking.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Fast ball tunnels past paddle | Moving ball in `_process` or non-swept position add | Use `CharacterBody2D` + `move_and_collide(velocity * delta)` in `_physics_process` |
| Unbeatable robotic AI | Snapping `ai.position.y = ball.position.y` | Rate-limit AI speed via `move_toward()` + reaction delay/jitter |
| Double point awarded on goal | Ball remains in `Goal` area across 2 frames | Guard with `point_scored: bool` flag, reset immediately on serve |

## 4. Game Feel / Juice / Camera

- Paddle squash flash + spark burst on impact, ball speed-colored `Line2D` trail, subtle screen shake on goal, rising pitch blip per rally hit count.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Expose `get_debug_state()` (`state`, `scores`, `mode`, `rally_count`, `ball_pos`, `ball_speed`).
- Persist `mode`, `ai_difficulty`, and `best_rally` in `user://paddle_duel_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Court size | `1280 × 720` | Clamped paddle Y |
| Paddle speed / height | `460 px/s` / `110 px` | — |
| Ball start / max speed | `380 px/s` / `820 px/s` | `+25 px/s` per hit |
| Match target | `7` points | Configurable |

## 7. Asset Upgrade Path

- Keep court, paddles, and ball rendering inside child `VisualRoot` nodes; swap geometric rectangles for stylized neon/wood/retro sprites without changing collision math.

## 8. Acceptance Scenarios & Validation

1. Launch with `--autostart --seed=1`. Verify serve transitions into live motion, paddle input moves `LeftPaddle` within court bounds (never leaves top/bottom).
2. Force ball past `GoalRight` → `scores[0] == 1`, ball resets to center for serve. Reach target score → `VICTORY`/`GAME_OVER`.
3. Verify 3× rematch resets `scores` to `[0, 0]`, `rally_count == 0`, zero errors.
