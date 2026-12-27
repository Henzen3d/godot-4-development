---
blueprint: snake
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/grid-logic.md]
---

# Snake (Grid-Eating Arcade)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Single-player 2D grid arcade with Title → Playing → Paused → Game Over/Victory → Clean Restart, wrap vs. solid-wall mode toggle, normal + optional bonus golden food, streak/combo speed feel, high-score persistence, keyboard + gamepad input, and zero-asset procedural visuals.
- **Non-goals:** Online leaderboards, multiplayer, procedural dungeon walls, external sprite/audio downloads.
- **Definition of Done:**
  1. Boots with zero errors/warnings and zero external assets.
  2. Double-tap inside one tick never reverses the snake 180° into itself.
  3. Stepping into the tail tip cell as it vacates is **allowed** (does not false-collide).
  4. Filling every cell triggers `VICTORY` cleanly without an infinite spawn loop.
  5. Three consecutive restarts preserve identical starting state (length 3, score 0, clean queue).

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                          # Owns GameState, tick accumulator, SnakeModel, RNG, signals
├── BoardView (Node2D)               # Renders checkerboard grid, walls, food, snake (smooth interp)
│   └── EatParticles (CPUParticles2D)
├── AudioController (Node)           # Null-safe procedural/SFX playback (eat, bonus, turn, crash)
└── UI (CanvasLayer)                 # MOUSE_FILTER_IGNORE on root HUD
    ├── HUD (Control)                # Score, Best, Length, Combo, Mode badge
    ├── TitleOverlay (Control)       # Play button (initial focus), Wall/Wrap toggle
    ├── PauseOverlay (Control)       # PROCESS_MODE_ALWAYS — Resume, Restart, Title
    └── EndOverlay (Control)         # Game Over / Victory, Score/Best, Retry (initial focus)
```

- **State owner:** `SnakeModel` (`RefCounted`, pure logic, zero Node imports) owns `body: Array[Vector2i]`, `prev_body: Array[Vector2i]`, `direction: Vector2i`, `dir_queue: Array[Vector2i]`, `food_cell: Vector2i`, `bonus_cell: Vector2i`, `bonus_timer: float`, `score: int`, `alive: bool`, `won: bool`.
- **Signals (`Main` → views/audio):** `state_changed(new_state)`, `ticked(model)`, `food_eaten(cell, is_bonus, combo)`, `crashed(cell)`, `victory()`.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_up` / `move_down` | W/S, Up/Down | D-pad / Left Stick |
| `move_left` / `move_right` | A/D, Left/Right | D-pad / Left Stick |
| `pause` | Escape, P | Start |
| `ui_accept` | Enter, Space | A / Cross |

### Critical Step Algorithm (Pure `SnakeModel.step()`)

```gdscript
func step(rng: RandomNumberGenerator) -> StringName:
	if not alive or won:
		return &"idle"
	prev_body = body.duplicate()
	if not dir_queue.is_empty():
		direction = dir_queue.pop_front()

	var head: Vector2i = body[0] + direction
	if wrap_walls:
		head = Vector2i(posmod(head.x, grid_size.x), posmod(head.y, grid_size.y))
	elif head.x < 0 or head.y < 0 or head.x >= grid_size.x or head.y >= grid_size.y:
		alive = false
		return &"wall_crash"

	var ate_normal: bool = (head == food_cell)
	var ate_bonus: bool = (bonus_cell != INVALID_CELL and head == bonus_cell)
	var will_grow: bool = ate_normal or ate_bonus

	# Tail tip vacates this tick unless growing — check self-collision against body slice.
	var check_end: int = body.size() if will_grow else body.size() - 1
	for i: int in range(check_end):
		if body[i] == head:
			alive = false
			return &"self_crash"

	body.push_front(head)
	if not will_grow:
		body.pop_back()
	if ate_normal:
		score += 10
		if not spawn_food(rng):
			won = true
			return &"victory"
		return &"ate_food"
	if ate_bonus:
		score += 50
		bonus_cell = INVALID_CELL
		return &"ate_bonus"
	return &"moved"
```

- Food spawn **must** use the free-cell list picker from `references/patterns/grid-logic.md`.
- Maintain a separate `occupied` dictionary or set for $O(1)$ lookups if grid exceeds `32 × 32`.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Pressing `UP` then `LEFT` quickly causes instant death | Single `next_dir` allows reversing 180° inside 1 tick | Bounded FIFO `dir_queue` (size 2) validated against `dir_queue.back()` (or `direction` when empty) |
| Dying when chasing your own tail tip | Checking `head in body` before removing the vacating tail | Exclude last segment when `not will_grow` |
| Game freezes when board is nearly full | `while occupied: pick_random()` loop | Build explicit free-cell list; return `VICTORY` if empty |
| Negative wrap coordinate bug | Using `%` instead of `posmod()` | Always wrap with `posmod(coord, grid_dim)` |
| Visual snake teleports across wall in Wrap mode | Lerping `prev_body[i]` to `body[i]` when Manhattan distance > 1 | Skip interpolation for any segment where `abs(curr.x - prev.x) > 1 or abs(curr.y - prev.y) > 1` |

## 4. Game Feel / Juice / Camera

- Smooth interpolation (`t = clampf(_accum / tick_interval, 0.0, 1.0)`) of head/body segments drawn with rounded joints, directional eyes on head, and tapered tail.
- Scale-pop tween on food spawn & pickup + burst particles + floating `+10` / `+50` popup.
- Tiny screen shake (3–5 px, 0.12 s, toggleable) and red flash on crash; celebratory pulse on new high score.
- Eat pitch escalation for quick consecutive pickups (reset after timeout).
- Alternating subtle checkerboard tiles with clear wall border (or glowing wrap-edge chevrons in Wrap mode).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md` for states, `--autostart`, `--seed=N`, `--no-save`, clean restart, and `get_debug_state()` (include `head`, `length`, `food`, `direction`, `alive`, `won`, `ticks`).
- Persist `high_score` (per mode: `solid` and `wrap`) in `user://snake_save.json` (`version: 1`).
- Keep board centered with integer/clean scale inside any aspect ratio.

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Grid size | `20 × 16` | `12×12` to `32×24` |
| Starting length | `3` (facing right, center-left) | Fixed |
| Base tick interval | `0.15 s` (~6.7 moves/s) | — |
| Speed ramp | `-0.004 s` per food eaten | Min `0.065 s` (~15.4 moves/s) |
| Bonus food chance | Every 5 normal foods, lifetime `6.0 s` | Optional countdown ring |

- Single `Node2D` `_draw()` renders the entire board in **1–2 draw calls**; zero node-per-segment allocation.

## 7. Asset Upgrade Path

- Keep `BoardView` reading strictly from `SnakeModel`. Swapping colored primitives for tiles/sprites (head/turn/straight/tail textures) touches only `BoardView._draw()` — rules, collision, and persistence remain untouched.

## 8. Acceptance Scenarios & Validation

1. **Headless pure-logic test (`SnakeModel`):**
   - *Reverse prevention:* heading `RIGHT`, queue `UP` then `LEFT` in one tick → executes `UP` then `LEFT` over two ticks; queuing `LEFT` directly is ignored.
   - *Tail chasing:* 4-segment snake in tight 2×2 loop moving into vacating tail cell → stays `alive == true`.
   - *Wall vs Wrap:* crossing `x = -1` kills in solid mode, wraps to `width - 1` in wrap mode.
   - *Victory:* filling last cell sets `won == true` without hanging.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=42`. Verify `get_debug_state().state == "PLAYING"`, `length == 3`, `score == 0`.
   - Inject `move_up`, wait 2 ticks, verify `head` moved north and `game_get_logs` has zero errors.
   - Drive into wall → verify `state == "GAME_OVER"`. Trigger retry 3× → verify `length == 3`, `score == 0`, same starting `head` for same seed.
   - Capture screenshot on `TITLE`, `PLAYING`, and `GAME_OVER` to verify legibility and non-overlapping UI.
