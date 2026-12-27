---
blueprint: fps-arena-3d
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md, references/patterns/pathfinding-and-navigation.md]
---

# 3D FPS Arena (First-Person Wave Shooter)

> **Combat companion override:** Enemy `Hurtbox` uses **NO i-frames** (all 8 Scatter pellets in one frame must apply, or batch damage per target per shot!) and gun hits trigger **NO `Engine.time_scale` hitstop** (use crosshair hit-marker + white flash + weapon kick instead). Keep `0.4 s` i-frames **only** on `Player/Hurtbox` against melee contact.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** Enclosed `32 × 32 m` 3D arena (walls `4 m`, `4–6` cover pillars `2.5 × 3 × 2.5 m`) with runtime-baked `NavigationRegion3D`, mouselook FPS controller, 2 weapons (`Carbine` hitscan + `Scatter` 8-pellet hitscan) with reload & infinite reserve ammo, 2 enemies (`Melee Rusher` + `Ranged Attacker` firing visible projectiles with LOS check), 5 waves + victory, hit markers, HP/ammo/wave HUD, pause releasing mouse, clean restart.
- **Non-goals:** Open-world streaming, multiplayer netcode, 15 weapons, complex IK animations.
- **Definition of Done:**
  1. Mouse captures only in `PLAYING`; always releases on `PAUSED`, `VICTORY`, `GAME_OVER`, and `TITLE`.
  2. Center-screen hitscan ray hits `Enemy/Hurtbox` (`Area3D`, `collide_with_areas = true`) aligned with the crosshair, and all 8 `Scatter` pellets count at point-blank range.
  3. Enemies bake cleanly at runtime with zero GPU-readback warning and navigate around cover pillars.
  4. Restarting resets waves, ammo, HP, enemies, tracers, and mouse capture cleanly.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D)                         # GameState, wave manager, score, mouse-mode ownership
├── WorldEnvironment                  # Readable lighting + sky/fog
├── DirectionalLight3D
├── Arena (Node3D)                    # NavigationRegion3D wrapping StaticBody3D floor, walls, pillars
├── EnemiesContainer (Node3D)         # NavigationAgent3D enemies (VisualRoot + CollisionShape3D + Hurtbox)
├── ProjectilesContainer (Node3D)     # Pooled visible enemy projectiles
├── VFXContainer (Node3D)             # Pooled impact sparks, 0.06 s tracers, muzzle flashes
├── Player (CharacterBody3D)          # Feet origin; CapsuleShape3D r=0.4, h=1.8 at y=0.9
│   ├── Head (Node3D)                 # y=1.6; pitch clamped [-80°, +80°]
│   │   ├── Camera3D                  # Hitscan PhysicsRayQueryParameters3D originates here!
│   │   └── WeaponRig (Node3D)        # Short viewmodel (Z >= -0.35 m) to avoid wall clipping
│   └── Hurtbox (Area3D)              # Layer 7 (0.4 s melee i-frames)
└── UI (CanvasLayer)                  # Crosshair + hit marker, HP, Ammo/Reload, Wave, Pause/End
```

- **Physics 3D note (4.6+):** a hand-written `project.godot` uses `DEFAULT`, not Jolt, unless `physics/3d/physics_engine="Jolt Physics"` is explicitly set (or created in the editor GUI). Never scale `CollisionShape3D` non-uniformly.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard / Mouse | Gamepad |
|---|---|---|
| `move_left/right/forward/back` | WASD | Left Stick |
| `jump` | Space | A / Cross |
| `fire` | Left Mouse | RT |
| `reload` | R | X / Square |
| `weapon_next` / `weapon_1` / `weapon_2` | Scroll, 1, 2 | Y / Triangle |
| `pause` | Escape, P | Start |

### Mouselook & Hitscan Contract (CRITICAL)

- Apply **yaw** (`rotation.y`) to `Player` and **pitch** (`rotation.x`, clamped `deg_to_rad(-80)..deg_to_rad(80)`) to `Head` inside `_unhandled_input` (`InputEventMouseMotion`). Add optional gamepad right-stick look with deadzone.
- **Hitscan query:** `PhysicsRayQueryParameters3D.create()` defaults to **`collide_with_areas = false`** — without setting it `true`, shots pass straight through `Area3D` hurtboxes!

```gdscript
var q := PhysicsRayQueryParameters3D.create(
	cam_origin,
	cam_origin - cam_basis.z * max_range,
	(1 << 0) | (1 << 5), # Layer 1 (World) + Layer 6 (Enemy Hurtbox); exclude Layer 3 body!
	[player.get_rid()]
)
q.collide_with_areas = true
var hit: Dictionary = get_world_3d().direct_space_state.intersect_ray(q)
```

- Draw visual tracer from `WeaponRig/Muzzle` to hit point (recycle/remove after `0.06 s`).
- **Ammo & reload:** infinite reserve ammo (prevents Wave 4 softlock); auto-reload on firing empty mag; block firing while `reloading`; cancel reload token on weapon switch or death.

### Runtime Arena NavMesh Bake (Verified on Godot 4.8)

1. Place `StaticBody3D` floor, walls, and pillars under `NavigationRegion3D`.
2. Set `nav_mesh.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS` (default `BOTH` warns on GPU mesh readback!) and `nav_mesh.agent_radius = 0.5`.
3. `await get_tree().physics_frame`, then run `NavigationServer3D.parse_source_geometry_data(nav_mesh, src, nav_region)` + `bake_from_source_geometry_data(nav_mesh, src)` and assign `nav_region.navigation_mesh = nav_mesh`.
4. In enemy `_physics_process`, always apply gravity, and skip horizontal path steering while `NavigationServer3D.map_get_iteration_id(agent.get_navigation_map()) == 0`.
5. Ranged enemies check `RayCast3D` line-of-sight before firing visible projectiles (never hitscan through pillars!).

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Bullets deal `0` dmg to enemies | `PhysicsRayQueryParameters3D.collide_with_areas` defaults to `false` | Explicitly set `q.collide_with_areas = true` and exclude Layer 3 |
| Point-blank `Scatter` deals `10` instead of `80` | Enemy `Hurtbox` i-frames drop pellets 2–8 | Disable i-frames on enemies; batch/apply every pellet |
| Mouselook freezes during gunfire | Hitstop setting `Engine.time_scale = 0.0` on hits | No `time_scale` hitstop in FPS; use hit-marker + flash + recoil |
| Enemies freeze forever on procedural arena | Calling `bake_navigation_mesh(false)` at `_ready()` or default `BOTH` | Use `PARSED_GEOMETRY_STATIC_COLLIDERS` + `NavigationServer3D` bake + `map_get_iteration_id() != 0` guard |
| Mouse trapped after Pause / Game Over | Missing centralized `mouse_mode` setter | `CAPTURED` only in `PLAYING`, `VISIBLE` everywhere else |
| Gun barrel clips inside pillars | Viewmodel extends beyond player capsule radius | Keep `WeaponRig` within `Z >= -0.35 m` (or `no_depth_test` material) |
| Reload fills wrong weapon after swap | Uncancelled `await` reload timer | Increment reload token on swap/death and abort stale `await` |

## 4. Game Feel / Juice / Camera

- Procedural weapon bob, recoil kick + recovery, 0.05 s muzzle flash, crosshair hit-marker flash (distinct kill sound/color), damage direction indicator, subtle camera shake on damage, pooled impact sparks.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `wave`, `enemies_remaining`, `hp`, `ammo`, `weapon_index`, `reloading`, `player_pos`, `kills`, `mouse_captured`.
- Debug hooks (`OS.is_debug_build()`, since MCP bridge lacks `mouse_motion`): `debug_aim_at(world_pos: Vector3)` and `debug_spawn_target(pos: Vector3) -> Node3D`.
- Persist `best_wave`, `best_score`, `mouse_sensitivity`, and `invert_y` in `user://fps_arena_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Notes |
|---|---|---|
| Player | `7.5 m/s` walk, `4.8 m/s` jump, `100 HP` | `0.4 s` melee i-frames |
| **Carbine** | `20` dmg, `0.11 s` rate, `24` mag, `1.1 s` reload | Infinite reserve |
| **Scatter** | `8 × 10` dmg, `0.65 s` rate, `6` mag, `1.4 s` reload | Infinite reserve |
| **Melee Rusher** | `60 HP`, `5.8 m/s`, `15` dmg / `0.9 s` (`1.6 m` reach) | Telegraph `0.25 s` |
| **Ranged Attacker** | `80 HP`, `3.6 m/s`, stops at `10–14 m`, `12` dmg proj (`14 m/s`) | LOS check, `1.6 s` cd, `0.35 s` telegraph |
| Arena / Waves | `32 × 32 m`, spawn `>= 10 m` from player, `5` waves (`5 → 18`) | Active cap `<= 25` |

## 7. Asset Upgrade Path (Tripo 3D / Blender `.glb`)

- Mount enemy `.glb` models inside `Enemy/VisualRoot` (`Y=0` feet, `-Z` forward) and weapon viewmodels inside `Head/WeaponRig`. Collision capsules, raycasts, and `NavigationAgent3D` radii stay unchanged.

## 8. Acceptance Scenarios & Validation

1. **Headless navigation & shotgun tests (sentinel runner, `--fixed-fps 60`):**
   - Spawn `Melee Rusher` behind a central cover pillar → assert `map_get_iteration_id() > 0` and enemy navigates around the pillar reducing distance to player within `3 s`.
   - Fire `Scatter` point-blank at a `60 HP` `Rusher` → assert all 8 pellets register (`80 dmg`), killing it in 1 shot.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=3`. Verify `state == "PLAYING"`, `wave == 1`, `enemies_remaining > 0`.
   - Pause → `paused == true` AND `mouse_captured == false`. Unpause → `paused == false`.
   - `debug_spawn_target` + `debug_aim_at` + fire → `ammo` decrements and target HP drops; reload refills mag. Restart 3× → clean reset, zero errors in `game_get_logs`.
