---
pattern: pathfinding-and-navigation
engine_min: "4.0"
tested_with: "4.8"
---

# Pathfinding & Navigation Pattern

Chooses the right Godot 4 pathfinding backend and avoids unit-stacking, blocked-maze, and frame-spike bugs. Used by Tower Defense, RTS, FPS Arena, and enemy AI in action games.

## 1. Choose the Right Backend

| Scenario | Recommended API | Why |
|---|---|---|
| Discrete grid / tile maze (Tower Defense, turn-based, grid RTS) | `AStarGrid2D` (4.1+) | Fast, deterministic, direct `set_point_solid()` toggle, zero navmesh rebake |
| Free-roam 2D arena with arbitrary polygons | `NavigationAgent2D` + `NavigationRegion2D` | Built-in polygon navmesh + avoidance |
| 3D arena / FPS / 3D RTS | `NavigationAgent3D` + `NavigationRegion3D` | Built-in 3D navmesh + `NavigationServer3D` |
| Hundreds of units chasing 1 goal on a grid | Flow field (BFS distance map from goal) | $O(\text{cells})$ once per map change instead of $O(\text{units})$ A* calls |

## 2. Tower-Defense Path Blocking Invariant

Never allow placing a tower that completely seals the path from **any** spawn to **any** goal **or** traps an active enemy. Before committing placement:

```gdscript
func can_place_obstacle(cell: Vector2i, spawns: Array[Vector2i], goal: Vector2i) -> bool:
	if _astar.is_point_solid(cell):
		return false
	_astar.set_point_solid(cell, true)
	var valid: bool = true
	for sp: Vector2i in spawns:
		if _astar.get_id_path(sp, goal).is_empty():
			valid = false
			break
	_astar.set_point_solid(cell, false)
	return valid
```

Also verify the cell is not occupied by an active enemy (`enemy_cell != cell`) before sealing it.

`AStarGrid2D` setup invariants:
- Set `astar.offset = Vector2(cell_size * 0.5, cell_size * 0.5)` so path points land on cell centers instead of top-left corners.
- Set `astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES` so units cannot clip diagonally through wall corners.
- Configure `region`, `cell_size`, and `offset` and call `astar.update()` **once** at init — calling `update()` later wipes all marked solid cells!

## 3. NavigationAgent Best Practices (2D & 3D)

- Wait **one physics frame** (`await get_tree().physics_frame`) after scene load or navmesh bake before calling `get_next_path_position()` — the `NavigationServer` synchronizes maps asynchronously.
- Throttle repath requests (e.g., 4–10 Hz or when target moves > `repath_distance_threshold`), never every frame for every unit.
- Always check `if agent.is_navigation_finished():` before steering toward `next_pos`.
- For `NavigationAgent3D`, keep `velocity` horizontal (`dir.y = 0.0`) unless flying, and apply gravity separately on `CharacterBody3D`.
- If `avoidance_enabled = true`, pass desired velocity via `agent.velocity = desired`, and **only** call `move_and_slide()` inside the `velocity_computed` callback.

## 4. Soft Separation & RTS Arrival

When many units move to the same click target, without separation/spread they collapse onto 1 pixel:
- Assign **formation offset slots** around the target point (grid/spiral offsets clamped to walkable space).
- Add lightweight local separation force from nearby allies (spatial hash or capped neighbor check).
- Use an **arrival radius** that scales slightly with group size so units stop cleanly instead of orbiting the destination forever.

## 5. Common LLM Pitfalls

- Calling `bake_navigation_mesh()` on the main thread every time a single unit moves.
- Computing `get_id_path()` every `_physics_process` frame for 100+ enemies (cache path and invalidate only on grid change).
- Ignoring unreachable targets (returning an empty path and indexing `path[0]` crashes).
- Leaving `cell_size` / `offset` on `AStarGrid2D` out of sync with the visual `TileMapLayer`.
