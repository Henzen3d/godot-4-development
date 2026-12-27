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

Never allow placing a tower that completely seals the path from **any** spawn to **any** goal **or** traps an active enemy inside a side pocket. Before committing placement:

```gdscript
func can_place_obstacle(cell: Vector2i, spawns: Array[Vector2i], goal: Vector2i, enemy_cells: Array[Vector2i]) -> bool:
	if _astar.is_point_solid(cell) or cell in spawns or cell == goal or cell in enemy_cells:
		return false
	_astar.set_point_solid(cell, true)
	var valid: bool = true
	for sp: Vector2i in spawns:
		if _astar.get_id_path(sp, goal).is_empty():
			valid = false
			break
	if valid:
		var seen: Dictionary = {}
		for ec: Vector2i in enemy_cells:
			if seen.has(ec):
				continue
			seen[ec] = true
			if _astar.get_id_path(ec, goal).is_empty():
				valid = false
				break
	_astar.set_point_solid(cell, false)
	return valid
```

`AStarGrid2D` setup invariants:
- Set `astar.offset = Vector2(cell_size * 0.5, cell_size * 0.5)` so path points land on cell centers instead of top-left corners.
- Set `astar.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES` so units cannot clip diagonally through wall corners.
- Configure `region`, `cell_size`, and `offset` and call `astar.update()` **once** at init — calling `update()` later wipes all marked solid cells!

## 3. NavigationAgent Best Practices (2D & 3D)

- **Map sync & runtime bake (verified on Godot 4.8):** a single `physics_frame` is **not** guaranteed enough after a runtime bake. Set `nav_mesh.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS` (default `BOTH` triggers a GPU-readback warning), `await get_tree().physics_frame` to register `StaticBody3D` colliders, then run `NavigationServer3D.parse_source_geometry_data(nav_mesh, src, nav_region)` + `bake_from_source_geometry_data(nav_mesh, src)` and assign `nav_region.navigation_mesh = nav_mesh`. In agent `_physics_process`, skip horizontal path steering while `NavigationServer3D.map_get_iteration_id(agent.get_navigation_map()) == 0`.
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
