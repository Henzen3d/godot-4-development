---
pattern: grid-logic
engine_min: "4.0"
tested_with: "4.8"
---

# Grid Logic Pattern

Separates discrete board/grid state from Godot rendering nodes. Used by Snake, Falling-Block Puzzle, Chess, Tower Defense, and discrete grid maps.

## 1. Core Invariant

**The grid array owns truth; nodes only mirror it.** Never detect occupancy, collisions, or win/loss rules by querying `Area2D` overlaps on a discrete board.

- Store the board in a pure `RefCounted` class (or plain `Array`) indexed as `y * width + x` (`Vector2i` cell coordinates).
- Keep board simulation runnable in **headless unit tests** with zero rendering dependencies.
- Use `cell_to_world(cell: Vector2i) -> Vector2` and `world_to_cell(pos: Vector2) -> Vector2i` (using `floori()`, never `int()`, so negative coordinates do not round toward zero!).

```gdscript
func world_to_cell(world_pos: Vector2, cell_size: float) -> Vector2i:
	return Vector2i(floori(world_pos.x / cell_size), floori(world_pos.y / cell_size))

func cell_to_world_center(cell: Vector2i, cell_size: float) -> Vector2:
	return (Vector2(cell) + Vector2(0.5, 0.5)) * cell_size
```

## 2. Fixed-Step Discrete Tick Accumulator

Separate logical ticks (e.g., 8 moves/s) from visual rendering (`60+ FPS`):

- Accumulate `delta` in `_physics_process(delta)` (or `_process(delta)` for pure board games).
- Step with `while _accum >= tick_interval:` capped with a max-steps guard (`const MAX_STEPS_PER_FRAME := 4`) to prevent spiral-of-death stalls after focus loss.
- Optionally interpolate visual positions between `prev_cell` and `curr_cell` using `t := clampf(_accum / tick_interval, 0.0, 1.0)`.
- Emit signals (`tick_advanced`, `cell_changed`, `entity_moved`) so rendering, audio, and particles stay decoupled.

## 3. Input Queue / Turn Buffering

LLM trap: overwriting a single `next_dir` variable causes players pressing `UP` then `LEFT` inside one tick to drop inputs or — worse in Snake — immediately reverse 180° into their own neck.

```gdscript
# Bounded FIFO queue (max 2 buffered turns) rejecting opposite/duplicate directions.
func queue_direction(dir: Vector2i, current_dir: Vector2i) -> void:
	var reference: Vector2i = _dir_queue.back() if not _dir_queue.is_empty() else current_dir
	if dir == Vector2i.ZERO or dir == reference or dir == -reference:
		return
	if _dir_queue.size() < 2:
		_dir_queue.append(dir)
```

Consume **one** direction per discrete tick (`_dir_queue.pop_front()`). Clear `_dir_queue` on restart.

## 4. Boundary & Wrap Helpers

- Support explicit policy enum: `CLAMP`, `WRAP` (`posmod(c.x, width)`), or `COLLIDE_WALL` (check `in_bounds(c)`).
- Always use `posmod()` for wrap-around — GDScript `%` returns negative values for negative operands.

## 5. Free-Cell Selection (Deterministic)

Never spawn food/items with an unbounded `while occupied:` loop (hangs when the board is full!). Build the list of empty cells and pick one using a seeded `RandomNumberGenerator`:

```gdscript
func pick_random_empty_cell(occupied: Dictionary, size: Vector2i, rng: RandomNumberGenerator) -> Vector2i:
	var free: Array[Vector2i] = []
	for y: int in range(size.y):
		for x: int in range(size.x):
			var c := Vector2i(x, y)
			if not occupied.has(c):
				free.append(c)
	if free.is_empty():
		return Vector2i(-1, -1) # Signal board full / victory!
	return free[rng.randi_range(0, free.size() - 1)]
```
