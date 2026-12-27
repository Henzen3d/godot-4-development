---
blueprint: voxel-sandbox-3d
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/procedural-chunk-worlds.md]
---

# 3D Voxel Sandbox (Chunked Block Builder Vertical Slice)

Archetype inspired by editable block-building worlds (*Minecraft*-style core loop). **Never spawn one Godot Node per block** — always read [`references/patterns/procedural-chunk-worlds.md`](../patterns/procedural-chunk-worlds.md) first.

## 0. Scope Contract, Non-Goals & Definition of Done

- **Milestone M1 (Editable World Core):** Finite chunk grid centered on origin (`5 × 5` chunks: `cx, cz ∈ [-2, +2]` of `16 × 32 × 16` = `80 × 32 × 80` blocks, world `x, z ∈ [-32, 31]`, `y ∈ [0, 31]`, `y == 0` unbreakable bedrock!) seeded with gentle heightmap hills + `GRASS`, `DIRT`, `STONE`, `WOOD`, `BRICK`, `SAND` palette (6 solid block types; translucent `GLASS` optional on a separate surface in M2), first-person controller, **3D DDA voxel raycast** with block wireframe highlight, Left-Click break, Right-Click place (inset AABB overlap guard!), hotbar (`1–6` + scroll), pause releasing mouse, clean restart.
- **Milestone M2 (Persistence & Polish — After M1):** Save/load modified block deltas per seed, baked corner Ambient Occlusion (AO), break/place particles + audio.
- **Non-goals:** Mobs/survival combat, crafting tables, redstone/circuits, dynamic flood-fill lighting engine, infinite multiplayer servers.
- **Definition of Done:**
  1. World uses **1 Node/Mesh per chunk** (25 chunk meshes total; `node_count < 150`).
  2. Breaking/placing at negative coordinates (`x = -1`, `z = -16`) and on chunk boundaries/corners updates **all** adjacent chunks with zero holes.
  3. Placing inside the player collider fails cleanly, while placing flush beside a floor/wall succeeds.
  4. Delta save/load restores exact edits after reload.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D)                         # GameState, seed, mouse capture, delta save/load
├── WorldEnvironment                  # Sky + gentle distance fog + ambient lighting
├── DirectionalLight3D                # Crisp sunlight with shadows
├── VoxelWorld (Node3D)               # Owns chunk Dictionary[Vector2i, VoxelChunk], dirty queue, DDA raycast
│   └── Chunk_X_Z (Node3D)            # position = (cx*16, 0, cz*16); 1 MeshInstance3D + 1 StaticBody3D
├── BlockHighlight (MeshInstance3D)   # BoxMesh size 1.006 centered at Vector3(target_block) + Vector3(0.5,0.5,0.5)
├── Player (CharacterBody3D)          # Origin at FEET!
│   ├── CollisionShape3D              # Box/Capsule 0.6×1.8×0.6 m, position = (0, 0.9, 0)
│   └── Head (Node3D)                 # position = (0, 1.6, 0); pitch -25° under --autostart -> Camera3D
└── UI (CanvasLayer)                  # Crosshair, Hotbar (1-6), Debug/Coords (optional), Pause
```

- **Chunk coordinate contract:** place `Chunk_X_Z.position = Vector3(cx * 16, 0, cz * 16)` and emit **chunk-local** vertices in `[0..16, 0..32, 0..16]` (never add world offset twice!).
- **Collision contract:** build `StaticBody3D`'s shape via `array_mesh.create_trimesh_shape()` (only when vertex count > 0) so physics matches CW visual faces identically (`ConcavePolygonShape3D.backface_collision` defaults to `false`).

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard / Mouse | Gamepad |
|---|---|---|
| `move_left/right/forward/back` | WASD | Left Stick |
| `jump` / `crouch` | Space / Shift (fly down) | A / B |
| `break_block` | Left Mouse | RT |
| `place_block` | Right Mouse | LT |
| `hotbar_1..6` / `hotbar_prev/next` | `1–6` / Mouse Wheel | LB / RB |
| `toggle_fly` | F | Y |
| `pause` | Escape, P | Start |

### Block Registry, Terrain & Bounds

- Block ID `0` = `AIR`; IDs `1..6`: `GRASS` (distinct top/side/bottom atlas tile!), `DIRT`, `STONE`, `WOOD`, `BRICK`, `SAND` (optional translucent `GLASS` in M2).
- Generate deterministic terrain with `FastNoiseLite` seeded from `--seed=N`. Layer **`y == 0` is unbreakable bedrock**; reject break/place outside `x, z ∈ [-32, 31]` or `y ∈ [1, 31]`.
- Spawn player **above** `get_surface_height(spawn_x, spawn_z) + 2` after the center chunk collision mesh is built.

### Block Place Overlap Guard (Feet-Origin + Inset)

```gdscript
# Player origin is at feet (CollisionShape3D at y=0.9). Inset 0.01 m so standing flush
# against a floor or wall never blocks adjacent placement due to float micro-sinking.
var block_aabb := AABB(Vector3(place_pos), Vector3.ONE)
var player_aabb := AABB(player.global_position - Vector3(0.29, -0.01, 0.29), Vector3(0.58, 1.78, 0.58))
if block_aabb.intersects(player_aabb):
	return false
```

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Freezing / 1 FPS on startup | One `MeshInstance3D` per voxel | Flat `PackedByteArray` + culled `ArrayMesh` per chunk (`procedural-chunk-worlds.md`) |
| Chunks scattered with 16 m gaps | Adding world offset to both `Chunk_X_Z.position` and vertices | Emit chunk-local vertices `[0..16, 0..32, 0..16]` with `Chunk_X_Z.position = (cx*16, 0, cz*16)` |
| Seams/holes at chunk edges/corners | Rebuilding only edited chunk or using `elif` | Use **independent `if`s** for `lx == 0/15` and `lz == 0/15` (plus diagonal corner chunk for AO) |
| Inverted / invisible faces | Wrong triangle winding in `ArrayMesh` | Godot front faces are **CLOCKWISE (CW)** viewed from outside (not CCW!) |
| Wrong blocks break at negative X/Z | Using `int()` / `/` / `%` in DDA or chunk math | Always use `floori()` and `posmod()`; guard `step == 0` with `t_delta/t_max = INF` (no `0 * INF = NaN`) |
| Player places block inside own legs or blocked by floor | Un-offset `CollisionShape3D` or zero-inset AABB | Keep feet at `Y=0`, shape at `Y=0.9`, and inset overlap AABB by `0.01 m` |
| Vertex AO / vertex colors invisible | `StandardMaterial3D.vertex_color_use_as_albedo` defaults to `false` | Explicitly set `vertex_color_use_as_albedo = true` on chunk material |
| `BlockHighlight` off by 0.5 m / Z-fighting | `BoxMesh` centered at `(0,0,0)` | Size `1.006`, position `Vector3(target_block) + Vector3(0.5, 0.5, 0.5)` |
| Player falls through floor or out of world | Spawning before trimesh or breaking `y == 0` | Build center chunk synchronously first; enforce unbreakable bedrock at `y == 0` |

## 4. Game Feel / Juice / Camera

- Crisp wireframe outline around targeted block + color-matched break particles + synthesized crunch/thud SFX + subtle hand bob/swing.
- **Vertex AO (M2):** per face vertex, check **3** tangent-plane neighbors (`side1`, `side2`, `corner`) and flip the quad diagonal when `ao0 + ao2 > ao1 + ao3` to eliminate shading artifacts.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Release mouse capture cleanly on `PAUSED`/`TITLE`.
- Persist sparse block deltas + player position + seed in `user://voxel_world_save.json` (`version: 1`, skip under `--no-save`).
- `get_debug_state()` returns: `state`, `seed`, `player_pos`, `chunk_count`, `node_count`, `selected_block`, `target_block`, `edits_count`, `mouse_captured`.
- Debug hooks (guarded by `OS.is_debug_build()`, since MCP bridge lacks `mouse_motion`): `debug_look_at(world_pos: Vector3)`, `debug_break_target() -> bool`, `debug_place_target(block_id: int) -> bool`.

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Budget |
|---|---|---|
| Chunk size | `16 × 32 × 16` | Flat `PackedByteArray` (`8192` bytes) |
| Active slice area | `5 × 5` chunks (`cx, cz ∈ [-2, +2]`) | `node_count` < `150`! |
| Reach distance (DDA) | `6.0 m` | Reject `dist == 0` for `place_pos` |
| Single-chunk remesh | Immediate on player edit | Target `< 5–10 ms` |

## 7. Asset Upgrade Path

- Replace colored vertex/atlas tiles with a pixel-art texture atlas (`Nearest` filtering, UV inset `0.002–0.005` to avoid bleeding). Block IDs stay invariant so meshing/collision never changes.

## 8. Acceptance Scenarios & Validation

1. **Headless math, DDA & boundary test (sentinel runner in `references/testing-and-ci.md`):**
   - Assert `world_to_chunk` / `world_to_local` on `-1`, `-16`, `-17`, `0`, `15`, `16`.
   - Assert 3D DDA hits negative coords (`(-0.2, 10.5, -0.5)` along `-X`), straight-down zero-axis ray `(0, -1, 0)` (no `NaN`), and rejects breaking `y == 0` bedrock.
   - Break a block at corner `(0, 10, 0)` → assert chunks `(0, 0)`, `(-1, 0)`, and `(0, -1)` all remesh cleanly.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=42`. Verify `chunk_count == 25`, `node_count < 150`, player grounded (`Y >= 0`, not falling below `-5`), camera pitched down `-25°`.
   - Call `debug_break_target()` → `edits_count` increments; attempt to place inside player legs → rejected; place flush beside wall → succeeds.
   - Pause releases mouse capture; capture screenshots of hills, `BlockHighlight`, and edited chunk seam.
