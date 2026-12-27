---
blueprint: snake
engine_min: "4.3"
tested_with: "4.8"
scope: complete
companions: [references/patterns/game-shell.md, references/patterns/grid-logic.md]
---

# Snake (Grid-Eating Arcade)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete game:** Single-player 2D grid arcade with Title → Playing → Paused → Game Over/Victory → clean restart, solid-wall vs. wrap mode, normal fruit + timed golden bonus, speed ramp, streak combo, per-mode high scores, keyboard + gamepad + optional touch swipe, and an original zero-asset "Cozy Orchard" procedural art direction (§4).
- **Non-goals:** Online leaderboards, multiplayer, procedural dungeon walls, external sprite/audio/font downloads, copying any commercial Snake game's palette, logo, or layout.
- **Definition of Done:**
  1. Boots with zero errors and zero external assets; 60 fps target holds at the maximum grid stress case.
  2. A 3-key input burst in one tick cannot reverse the snake 180°; the third excess turn is rejected, not queued.
  3. Stepping into the tail tip as it vacates is allowed; pausing mid-tick never advances logic, and restart clears queue + accumulator.
  4. Full-board victory triggers cleanly whether the last cell is normal fruit or the golden bonus; bonus expiry restores regular fruit when the bonus was the sole remaining target.
  5. Three consecutive restarts preserve identical starting state (length 3, score 0, clean queue, zero accumulator, zero orphan nodes).

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node)                         # FSM, SnakeModel, seeded RNG, tick accumulator, signals, save I/O
├── BoardView (Node2D)              # ALL board art in one _draw(); static frame/checker cached texture
├── AudioController (Node)          # Null-safe pooled SFX (procedural or later streams)
└── UI (CanvasLayer)
    ├── HudBar (Control)            # Integrated top bar: icons + score/best/streak + mute/fullscreen/pause
    ├── ControlHint (Control)       # First-move arrow-key pill over field; MOUSE_FILTER_IGNORE
    └── Cards (Control)             # TitleCard (Play, mode toggle, PeekPreview), PauseCard, EndCard (Retry/Title)
```

- **Pure state owner:** `SnakeModel` (`RefCounted`, zero `Node` imports) owns `grid_size`, `wrap_walls`, `body`, `prev_body`, `direction`, `dir_queue`, `food_cell`, `bonus_cell`, `bonus_timer`, `score`, `combo`, `combo_timer`, `foods_eaten`, `ticks`, `bulge_t`, `alive`, `won`.
- **Signals (`Main`):** `state_changed(new_state)`, `ticked(model)`, `food_eaten(cell, is_bonus, combo)`, `crashed(cell)`, `victory()`, `hint_dismissed()`.
- **View contract:** `BoardView` only reads the model and its own view timers (`_time`, particles, popups, cheek/tongue/crash timers); it never mutates rules. `HudBar` overlays the frame using shared layout metrics (`CELL`, frame rect, field origin, header height) computed by `BoardView`/`Main`, so header and board stay aligned at any aspect ratio.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad | Touch (optional) |
|---|---|---|---|
| `move_up/down/left/right` | W/S, A/D or Arrow keys | D-pad / Left Stick | Swipe ≥ 24 px, dominant axis; ignore diagonals below 1.5:1 ratio |
| `pause` | Escape, P | Start | HUD pause button |
| `toggle_mute` / `toggle_fullscreen` | M / F11 | HUD icon buttons via focus | HUD buttons |
| `ui_accept` / `ui_cancel` | Enter/Space, Escape | A/Cross, B/Circle | Card buttons |

- Route menu actions through standard focusable `Button`s (initial focus via deferred `grab_focus()`); gameplay direction input comes only from InputMap actions in `_unhandled_input` (ignore `event.is_echo()`), never hardcoded keycodes. First accepted or rejected directional press fades `ControlHint` once.
- **Constants:** `INVALID_CELL := Vector2i(-1, -1)`, `MAX_QUEUED_TURNS := 2`, `FOOD_POINTS := 10`, `BONUS_POINTS := 50`, `BONUS_EVERY := 5`, `BONUS_LIFETIME := 6.0`, `COMBO_WINDOW := 2.5`, `BASE_TICK := 0.15`, `SPEED_STEP := 0.004`, `MIN_TICK := 0.065`.

```gdscript
func queue_dir(dir: Vector2i) -> bool:
	if not alive or won or dir == Vector2i.ZERO or dir_queue.size() >= MAX_QUEUED_TURNS:
		return false
	var reference: Vector2i = dir_queue.back() if not dir_queue.is_empty() else direction
	if dir == reference or dir == -reference:
		return false
	dir_queue.append(dir)
	return true

func tick_interval() -> float:
	return clampf(BASE_TICK - SPEED_STEP * foods_eaten, MIN_TICK, BASE_TICK)
```

```gdscript
func step(rng: RandomNumberGenerator, dt: float) -> StringName:
	if not alive or won:
		return &"idle"
	prev_body = body.duplicate()
	ticks += 1
	if combo_timer > 0.0:
		combo_timer = maxf(0.0, combo_timer - dt)
		if combo_timer == 0.0:
			combo = 0
	if bonus_cell != INVALID_CELL:
		bonus_timer -= dt
		if bonus_timer <= 0.0:
			bonus_cell = INVALID_CELL
			bonus_timer = 0.0
			if food_cell == INVALID_CELL and not spawn_food(rng):
				return _finish_victory()
	if bulge_t >= 0.0:
		bulge_t += 1.0
	if not dir_queue.is_empty():
		direction = dir_queue.pop_front()

	var head: Vector2i = body[0] + direction
	if wrap_walls:
		head = Vector2i(posmod(head.x, grid_size.x), posmod(head.y, grid_size.y))
	elif not _in_bounds(head):
		alive = false
		return &"wall_crash"
	var ate_normal: bool = food_cell != INVALID_CELL and head == food_cell
	var ate_bonus: bool = bonus_cell != INVALID_CELL and head == bonus_cell
	var will_grow: bool = ate_normal or ate_bonus
	var check_end: int = body.size() if will_grow else body.size() - 1
	for i: int in range(check_end):
		if body[i] == head:
			alive = false
			return &"self_crash"

	body.push_front(head)
	if will_grow:
		bulge_t = 0.0
	else:
		body.pop_back()
		return &"moved"

	if ate_normal:
		food_cell = INVALID_CELL
		score += FOOD_POINTS
		foods_eaten += 1
	if ate_bonus:
		bonus_cell = INVALID_CELL
		bonus_timer = 0.0
		score += BONUS_POINTS
	combo += 1
	combo_timer = COMBO_WINDOW
	if body.size() == cell_count():
		return _finish_victory()
	if ate_normal:
		# false is valid here: the active bonus is the only remaining cell and becomes the sole target.
		spawn_food(rng)
		if foods_eaten % BONUS_EVERY == 0 and bonus_cell == INVALID_CELL:
			spawn_bonus(rng)
		return &"ate_food"
	# Ate bonus: no regular food means the bonus was the last free cell.
	if food_cell == INVALID_CELL:
		return _finish_victory()
	return &"ate_bonus"
```

- **Spawn helpers:** scan the grid into a free-cell list (row-major) and pick with `rng.randi_range(0, free.size() - 1)`; never use `while occupied:`. `spawn_food` excludes `body` + `bonus_cell`; `spawn_bonus` excludes `body` + `food_cell` + `bonus_cell`; either returns `false` on an empty list. `_free_cells` uses plain `Dictionary`/array checks: **no typed `Dictionary[K, V]`** because `engine_min` is 4.3.
- **Reset contract:** `reset(rng, wrap, grid)` puts head at `(w/2 + 1, h/2)` with body `[head, head + LEFT, head + LEFT * 2]`, copies `prev_body`, clears queue/score/combo/timers/bonus/`bulge_t`/`foods_eaten`/`ticks`, then calls `spawn_food(rng)`; `Main` sets `_accum = 0.0` and cancels view tweens/particles.
- **Invariant (active play, `alive and not won`):** with no active bonus, `food_cell` is valid; `food_cell == INVALID_CELL` is legal **only** when an active bonus is the sole remaining non-body cell. Bonus expiry respawns regular food in that vacated cell; eating that sole bonus wins. `_finish_victory()` sets `won = true`, clears both food cells/timer, returns `&"victory"`; `cell_count()` is `grid_size.x * grid_size.y`.
- **Tick accumulator & pause:** in `Main._physics_process(delta)` only while `state == PLAYING`: `_accum += delta`; `while _accum >= model.tick_interval() and steps < 4: var dt: float = model.tick_interval(); _accum -= dt; _tick_once(dt); steps += 1`; after the cap discard backlog (`_accum = 0.0`) to prevent spiral-of-death on focus hitches. Pausing stops `_physics_process` (Main stays `PROCESS_MODE_INHERIT`; only pause controller/cards/UI audio are `PROCESS_MODE_ALWAYS`) so `_accum` and queue are frozen, not lost; resume continues from the same phase. Restart zeroes both.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Instant 180° death on fast `UP` then `LEFT` | One `next_dir` slot validated against current direction only | Max-2 FIFO validated against `dir_queue.back()` (or `direction` when empty); one pop per tick |
| Dying when chasing own tail tip | Checking whole body before tail vacates | On non-growing tick exclude `body[-1]`; on growing ticks check all cells |
| Food/bonus overlap or near-full board freezes | Spawn picks with occupied-check loop or ignores the other item | Free-cell list excluding body + other item; `false` on empty; never loop |
| Soft-lock when only bonus remains, or stale golden food after countdown | Spawning regular food assumed always possible; timer not handled in `step` | Allow `food_cell = INVALID_CELL` only while solo bonus exists; expire bonus before movement and respawn food in that cell; victory when body fills |
| Snake "rewinds"/overlaps/ghosts one tick after eating | Indexing `prev_body[i]` for every vertex when `prev_body` is one shorter | Growing tick: only head lerps `prev_body[0] → body[0]`; vertices `i ≥ 1` stay at `body[i]` (tail did not move) |
| Tube streaks across the board in Wrap mode | Lerping wrapped segments or joining them in one polyline | If a segment jumps > 1 cell, snap that segment to its target and skip every edge whose endpoints are > 1.5 cells apart |
| Snake speed-ups make eyes/fruit/particles stutter or run too fast | Visual timers driven by tick count or `_accum` | Drive `_time`, bob, blink/tongue, particles, ring, cheeks in `_process(delta)`; use `_accum / tick_interval()` only for movement interpolation |
| HUD/hint swallows clicks or blocks board/touch | Default `Control.mouse_filter == STOP` on full-rect overlays | `MOUSE_FILTER_IGNORE` on HUD/hint/non-interactive labels; only actual buttons `STOP`; hint fades on input |
| Gaps, kinks, or seams at corners / shadow drawn over snake | Relying on `draw_polyline` (constant width, no round joins) or single antialiased strokes; wrong draw order | Edges with `draw_line(..., true)` + vertex `draw_circle` discs; opaque body passes; draw **all** shadows before solids; never bridge wrap seams |
| Works on 4.8, syntax/types fail on 4.3 | Typed `Dictionary[K, V]` (4.4+) or variant-inferred locals | Plain `Dictionary` / explicit types in core; validate against `engine_min` |

## 4. Game Feel / Juice / Camera

- **Original art direction — "Cozy Orchard":** deep evergreen frame enclosing a bright, low-contrast pistachio checkerboard; a jade tubular snake; plump coral fruit; honey-gold bonus. Use these semantic tokens only via `const`/theme (never scattered literals); all text uses the default theme font so Web exports need no font download.
- **Palette (original; adjust only as a set):**

| Role | Hex | Role | Hex |
|---|---|---|---|
| `frame_bg` | `#17232B` | `tile_a` | `#D5EEDC` |
| `tile_b` | `#C7E6D2` | `shadow` | `#081418` @ 18–22% alpha |
| `snake_primary` | `#168A70` | `snake_band` | `#0F6F5C` |
| `snake_highlight` | `#5CC9A3` | `food_main` | `#FF665C` |
| `food_leaf` | `#3F9E57` | `bonus_gold` | `#FFC857` |
| `ui_accent` | `#FF8E6E` | `ui_text` | `#F7F2E8` |

- **Framing & header:** center a rounded frame sized from `CELL = floori(min(avail.x / (grid.x + 1.1), avail.y / (grid.y + 2.1)))`; side/bottom padding `0.55 * CELL`, top header `1.55 * CELL`. `BoardView` draws `frame_bg`, a subtle inner lip, and the checker field; solid mode gets a raised dark lip, wrap mode gets low-contrast edge chevrons entering/exiting both axes. The slim integrated `HudBar` sits inside that top strip: procedural 16–20 px fruit icon + bold score, trophy icon + Best, small length/streak chips, and right-aligned rounded vector icon buttons (mute, fullscreen, pause) with `ui_accent` hover/focus rings, tooltips, ≥ 36 px visuals and 44 px touch hit rects. Render counter digits into fixed-width slots so numbers do not jitter.
- **Cached static layer / draw order:** bake frame + checkerboard once per resize into one generated `ImageTexture` and draw it with a single `draw_texture_rect`; redraw dynamic layers in one `BoardView._draw()`. Strict order: static field → **all** soft shadows → food/bonus ring → snake base tube → bands/sheen/bulge → head → eyes/mouth/tongue → sparkles/popups → crash tint. One CanvasItem, zero per-segment or per-particle nodes.
- **Smooth interpolation inputs:** `t := clampf(_accum / tick_interval(), 0.0, 1.0)`. Same-size `prev_body`/`body`: lerp `prev_body[i] → body[i]`. Growing tick (`body.size() == prev_body.size() + 1`): head `prev_body[0] → body[0]`; every `i ≥ 1` is stationary at `body[i]` (no ghost segment, no tail-back flicker). Wrap jump (candidate `|dx| > 1` or `|dy| > 1`): use target cell directly and mark that segment as a seam; the tube helper skips seam edges. Convert cells to centers via `(Vector2(cell) + Vector2(0.5, 0.5)) * CELL`.
- **Continuous tube (never square segments):** `HEAD_R = 0.38 * CELL`; for `n` vertices, taper over the last four cells: `u_i = clampf((n - 1 - i) / maxf(float(mini(n - 1, 4)), 1.0), 0.0, 1.0)`, `r_i = HEAD_R * lerpf(1.0, 0.58, smoothstep(0.0, 1.0, u_i))`. Add the swallow bulge when `bulge_t >= 0`: `r_i += 0.10 * CELL * exp(-pow((i - (bulge_t + t)) / 1.2, 2.0))`. Stroke every pass edges-first, then discs, using edge width `r_i + r_{i+1} = 2 × mean radius`; opaque body passes prevent double-blend seams; vertex discs fill sharp corners and round both caps:
```gdscript
func _stroke(pts: PackedVector2Array, radii: PackedFloat32Array, color: Color, offset: Vector2 = Vector2.ZERO) -> void:
	for i: int in range(pts.size() - 1):
		if pts[i].distance_to(pts[i + 1]) > _cell * 1.5:
			continue # wrap seam or snapped segment: never bridge across the board
		draw_line(pts[i] + offset, pts[i + 1] + offset, color, radii[i] + radii[i + 1], true)
	for i: int in range(pts.size()):
		draw_circle(pts[i] + offset, radii[i], color)
```
- **Grounded 2.5D depth & body detail:** before any solid pass, draw the entire snake tube, head, fruit, bonus, and preview shadows with `shadow` color at `offset = Vector2(0, 0.12 * CELL)` (≈ +4 px at 36 px cells) and slightly expanded radii; shadow alpha stays 16–22% so overlap does not read as dirt. Base tube is `snake_primary`; alternate 2-cell spans get opaque `snake_band` tint; a centered dorsal sheen (same edge+disc helper with radii `0.38 * r_i`, color `snake_highlight`) sits inside the base. Eating resets `bulge_t = 0`; `step` advances it once per later tick; draw center `bulge_t + t`, fading out after it passes the tail (set `bulge_t = -1`). Reset clears it.
- **Expressive head:** orient with `facing = (head_pos - neck_pos).normalized()`, falling back to `Vector2(direction)` on zero length or when `head_pos.distance_to(neck_pos) > 1.5 * CELL` (wrap seam); apply `draw_set_transform(head_pos, facing.angle())` so +X is forward, draw details in local cell units, then reset the transform. Two large white sclera discs (radius `0.135 * CELL`, at local `(0.14, ±0.20) * CELL`) carry dark `frame_bg` pupils (radius `0.062 * CELL`) plus a tiny white specular dot. Each pupil tracks the **nearest edible target** (normal fruit or active bonus): rotate the head→target vector into the local frame, then offset each pupil from its sclera center by at most `0.07 * CELL`. Add two tiny nostril dots near the snout. Idle **tongue flick**: every 2.2–4.0 s (seeded view RNG, never the model RNG), for 0.18 s draw a forked `food_main`-coral line extending `0.24 * CELL` from the snout, then retract.
- **Mouth anticipation, chew & crash:** let `d = head_pos.distance_to(target_pos) / CELL`; mouth openness `= 1.0 - smoothstep(1.2, 1.9, d)` (opens within ~2 cells, closed otherwise) and draw a dark rounded wedge at the snout. On `food_eaten`, set `cheek = 1.0` and `chew_hold = 0.12`: mouth snaps shut, head scale becomes `1.0 + 0.10 * cheek`, cheeks puff outward, then decay in `_process` (`move_toward(..., delta / 0.18)`). On `crashed`, set `crash_t = 1.0` (0.32 s decay): replace eyes with crossed X strokes, recoil the head along `-facing` by `sin(progress * PI) * 0.14 * CELL`, squash `(1.14, 0.86)` at impact, and flash the field coral at ≤ 10% alpha; skip tongue/mouth while crashed.
- **Lush fruit & bonus:** normal fruit is a plump rounded silhouette (union of overlapping discs, max radius ≈ `0.32 * CELL`), never a square: short curved stem, tilted two-disc leaf in `food_leaf`, white glossy highlight at upper-left, shadow beneath. Idle bob `±0.03 * CELL` (`sin(_time * 2.4)`) plus gentle breathing scale `1.0 ± 0.03`; spawn pop `0.4 → 1.08 → 1.0`. Bonus is a distinctly **diamond/4-point-star** gem in `bonus_gold` (plus an inner `ui_text` spark), rotating slowly, surrounded by a dark track and a `draw_arc` countdown ring (radius `0.44 * CELL`, width `0.07 * CELL`, from `-PI/2` clockwise through `TAU * bonus_timer / BONUS_LIFETIME`), so it is identifiable without color. Pickup: fruit scales to `0` over 0.16 s; pop 12 short starburst streaks (normal, 0.25 s) or 18 longer 4-point flecks + an expanding gold ring (bonus, 0.35 s); float `+10` / `+50` default-font text upward 0.8 cell and fade over 0.6 s. Cap live streaks at 64 and popups at 8.
- **Diegetic onboarding & cards:** one reusable rounded card (`StyleBoxFlat`, corner radius 22 px, `frame_bg` at ~96% alpha, `ui_accent` focus ring) hosts Title / Pause / End states. TitleCard stacks a clipped `PeekPreview` strip (mini checker tiles with a tiny jade snake head/neck peeking in from the left, bobbing and tongue-flicking on `_time`), title, one primary Play button (initial focus), a two-state wall/wrap toggle, and per-mode Best. EndCard reuses the PeekPreview strip (victory bounce or tiny X-eyed peek), "Game Over" or "Victory", final score, Best/New Best badge, Retry (initial focus) and Title; PauseCard shows Resume, Restart, Title (no preview needed). Use ≥ 44 px touch targets. In `PLAYING`, show `ControlHint` as a translucent central-bottom pill over the field with four procedurally drawn arrow keycaps + "WASD / Arrows / Stick / Swipe": `MOUSE_FILTER_IGNORE`, never steals input; on first directional press tween `modulate:a → 0` over 0.25 s, then hide (reset on a new run).
- **Camera/feedback:** shake only `BoardView` (not HUD/cards) by 3–5 px for 0.12 s on crash via decaying random offset, gated by the `shake` setting; pulse the Best chip on a new record; on Victory sweep a brief `ui_text`/`bonus_gold` confetti sparkle along the frame. Keep gamepad feedback optional (no vibration required).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`: single state owner, `--autostart` / `--skip-title`, `--seed=<int>`, `--no-save`, `--save-suffix=<name>`; focus first buttons; reset pause/`time_scale`/queue/accumulator on every retry; never let HUD/hint overlays consume gameplay clicks.
- **Input details:** D-pad/Left Stick map to the four move actions (deadzone 0.35; ignore key/stick echo); touch swipe maps the dominant axis to the same `queue_dir()`. Pause freezes the accumulator and queue; only the pause controller, cards, and UI audio use `PROCESS_MODE_ALWAYS`. Gamepad menus rely on focus neighbors; no mouse-only action is required.
- **Audio:** `AudioController` uses null-safe pooled `AudioStreamPlayer`s (or `AudioStreamGenerator` blips unlocked on first gesture for Web): distinct eat, bonus, turn, crash, UI click, new-best chime. Eat pitch rises with `combo` steps and resets after `COMBO_WINDOW`; all procedural streams are optional, and the game must run silently if audio is unavailable.
- **Persistence:** `user://snake_save.json` (`version: 1`) stores `high_scores: {solid, wrap}`, `settings: {master, sfx, muted, shake, fullscreen}`, and `last_mode`; tolerate missing/corrupt fields by falling back to defaults. Tests use `--no-save`/`--save-suffix=test` so real scores are never polluted.
- **`get_debug_state()` returns:** `state`, `score`, `best` (current mode), `length`, `head`, `food`, `bonus`, `bonus_timer`, `direction`, `queue`, `alive`, `won`, `combo`, `foods_eaten`, `tick_interval`, `ticks`, `accum`, `seed`, `paused`, `time_scale`.
- **Debug hooks (guarded by `OS.is_debug_build()`, active only in `PLAYING`; return `bool`):** `debug_queue_dir(dir: Vector2i)` (delegates to `queue_dir`); `debug_set_food(cell: Vector2i)` (rejects out-of-bounds/body/active bonus); `debug_set_bonus(cell: Vector2i, time_left: float = 6.0)` (`INVALID_CELL` clears; otherwise rejects out-of-bounds/body/food). Hooks mark the view dirty and never bypass the normal model step.

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds / Notes |
|---|---|---|
| Grid size | `20 × 16` | `12×12` to `32×24`; player-visible option, no hidden difficulty scaling |
| Start | Length `3`, head `(w/2 + 1, h/2)`, facing right | Fixed; tail occupies left cells |
| Logic tick | `0.15 s` (`6.7` moves/s) | `tick_interval() = clampf(0.15 - 0.004 * foods_eaten, 0.065, 0.15)` |
| Speed ramp | `-0.004 s` per **normal** fruit | Min `0.065 s` (`15.4` moves/s); bonus never accelerates |
| Bonus | Every `5` normal fruits, lifetime `6.0 s`, `+50` | Drawn only if a free cell exists; ring shows remaining time |
| Combo | Any fruit within `2.5 s` | Display + SFX pitch only; does not multiply score |
| View budgets | `CELL` adaptive; `HEAD_R=0.38 CELL`; shadow `+0.12 CELL` | ≤ 64 streak particles, ≤ 8 popups, zero nodes per segment |

- **Performance contract:** all board art lives in `BoardView._draw()` as one cached background texture pass plus one batched dynamic vector pass; zero per-segment/per-particle nodes; `queue_redraw()` once per frame while effects animate; logic tests run without the view. Headless stress: `32 × 24` full-board chase stays within frame budget; acceptance measures no node-count growth during a 60 s run.

## 7. Asset Upgrade Path

- `SnakeModel`, collision, scoring, saves, and debug hooks never change. Swap `BoardView` fills for original tile textures, a ribbon/sprite skin (head, straight, corner, tail, fruit, bonus) or a generated `.svg`/PNG atlas while keeping the same cell centers, interpolated head angle, seam breaks, and shadow offset; audio swaps only the `AudioStream` resources inside `AudioController` after first-gesture unlock. Keep all replacement art original/licensed and preserve color-independent shapes (fruit vs. diamond + ring).

## 8. Acceptance Scenarios & Validation

1. **Headless pure-logic tests (`SnakeModel`, sentinel runner per `references/testing-and-ci.md`):** `godot --headless --path . --import`, then `godot --headless --path . --script res://tests/test_runner.gd`. Runner extends `SceneTree`, arms a failing watchdog (`create_timer(60.0, true, false, true).timeout` → `printerr` + `quit(1)`), requires every test function to return `true`, counts non-`true` as failure, and ends with `quit(1 if _failed > 0 else 0)`. Cases:
   - Queue: heading right, queue `UP`, `LEFT`, third `DOWN` rejected; two ticks turn up then left. With `[UP]` queued, `RIGHT` is accepted (not opposite to queued back), `DOWN` is rejected.
   - Tail chase: 4-segment snake in a 2×2 loop moving into the vacating tail cell stays alive. Solid wall kills; wrap `x = -1 → width-1`.
   - Victory: 4×3 board, body 11 + food = last cell → `ate_food` returns `victory`, `body.size() == 12`, then `idle`. Solo bonus left after normal eat: `food_cell == INVALID`, bonus expiry respawns food in the vacated cell; eating the solo bonus wins.
   - Bonus: spawn never overlaps body/food/bonus; a bonus whose timer expires at tick start clears before movement (not eaten as bonus; if regular food was absent, that cell now holds regular food); a live bonus gives `+50`, grows, and does **not** increase `foods_eaten`/speed; speed clamps at `0.065`; combo resets after `2.5 s`; reset restores length 3, score 0, empty queue, `bulge_t == -1`.
2. **Headless smoke boot:** `godot --headless --path . --quit-after 300 -- --autostart --seed=42 --no-save > smoke.log 2>&1`; scan for `SCRIPT ERROR|PARSE ERROR|^ERROR:` (exit code 0 alone is not proof). Runtime verification must supplement headless because rendering/UI/audio are invisible headless.
3. **Runtime / MCP playtest (`--autostart --seed=42 --no-save`):**
   - Assert `get_debug_state()` (single expression, no `return`) reports `state == "PLAYING"`, `length == 3`, `score == 0`, `accum < tick_interval`. Verify `ControlHint` is visible; inject `move_up`; after 2 ticks head moved north, hint alpha faded toward 0, HUD/gameplay click targets still respond, logs show zero errors.
   - `debug_set_food` on a safe cell directly ahead → tick → score `+10`, bulge active, cheek pop; `debug_set_bonus(safe_free_cell, 2.0)` → steer into it → ring visible/depleting, `+50`; let another bonus expire and verify it disappears and (when food invalid) food returns. `debug_queue_dir` 3× rapidly (two valid turns + one extra) → only 2 accepted, third returns false.
   - Pause mid-tick → wait 0.5 s real time → state `PAUSED`, `accum`/`ticks` unchanged; resume advances from the same phase. Crash into a wall → `GAME_OVER`, X-eyes/recoil screenshot; Retry 3× → length 3, score 0, `queue == []`, `accum == 0`, `tick_interval == 0.15`, zero orphan-node growth over a 60 s soak.
   - Capture screenshots at TITLE (card + live PeekPreview), PLAYING with hint, fruit within 2 cells (open mouth + pupil tracking), active bonus with countdown ring, and GAME_OVER; confirm palette contrast, continuous tube with no corner gaps/seams, shadows under (never over) solids, and no HUD/card overlap at 16:9, 4:3, and 21:9.
