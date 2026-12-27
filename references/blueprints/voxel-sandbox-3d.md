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

- **Milestone M1 (Editable World Core):** Finite chunk grid centered on origin (`5 × 5` chunks: `cx, cz ∈ [-2, +2]` of `16 × 32 × 16` = `80 × 32 × 80` blocks, so negative world coordinates like `x = -1, z = -16` exist!) seeded with gentle heightmap hills + `GRASS`, `DIRT`, `STONE`, `WOOD`, `BRICK`, `SAND` palette (6 solid block types; translucent `GLASS` optional on a separate surface in M2), first-person controller (walk, jump, fly toggle optional), **3D DDA voxel raycast** with crisp block wireframe highlight, Left-Click break, Right-Click place (preventing placing inside player AABB!), hotbar (`1–6` + scroll), pause releasing mouse, clean restart.
- **Milestone M2 (Persistence & Polish — After M1):** Save/load modified block deltas per seed, subtle baked vertex Ambient Occlusion (AO) on corners, break/place particles + audio.
- **Non-goals:** Mobs/survival combat, crafting tables, redstone/circuits, dynamic flood-fill lighting engine, infinite multiplayer servers.
- **Definition of Done:**
  1. World uses **1 Node/Mesh per chunk** (25 chunk meshes total for `5 × 5` — NOT 200,000 nodes!).
  2. Breaking/placing a block at negative coordinates (`x = -1`, `z = -16`) and on a **chunk boundary** updates BOTH adjacent chunks with zero missing faces or holes.
  3. Trying to place a block overlapping the player collider is safely rejected.
  4. Delta save/load restores exact edits after reload.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D)                         # GameState, seed, mouse capture, delta save/load
├── WorldEnvironment                  # Sky + gentle distance fog + ambient lighting
├── DirectionalLight3D                # Crisp sunlight with shadows
├── VoxelWorld (Node3D)               # Owns chunk Dictionary[Vector2i, VoxelChunk], dirty queue, DDA raycast
│   └── Chunk_X_Z (Node3D)            # Exactly 1 MeshInstance3D (ArrayMesh) + 1 StaticBody3D (ConcavePolygonShape3D)
├── BlockHighlight (MeshInstance3D)   # Crisp wireframe cube snapped to targeted voxel
├── Player (CharacterBody3D)          # First-person move/jump/optional fly, Head + Camera3D
│   ├── CollisionShape3D              # Box/Capsule (~0.6 × 1.8 × 0.6 m)
│   └── Head (Node3D) -> Camera3D
└── UI (CanvasLayer)                  # Crosshair, Hotbar (1-6), Debug/Coords (optional), Pause
```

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

### Block Registry & Terrain

- Block ID `0` = `AIR` (non-solid, transparent).
- IDs `1..6`: `GRASS` (distinct top/side/bottom atlas tile!), `DIRT`, `STONE`, `WOOD`, `BRICK`, `SAND` (optional translucent `GLASS` on a separate surface in M2).
- Generate deterministic terrain with `FastNoiseLite` seeded from `--seed=N` (built into Godot 4 — zero external libs!).
- Spawn player **above** `get_surface_height(spawn_x, spawn_z) + 2` after the center chunk collision mesh is built (never spawn inside solid terrain or falling into void!).

### Block Place Overlap Guard

Before committing `place_pos`:
```gdscript
var block_aabb := AABB(Vector3(place_pos), Vector3.ONE)
var player_aabb := AABB(player.global_position - Vector3(0.3, 0.0, 0.3), Vector3(0.6, 1.8, 0.6))
if block_aabb.intersects(player_aabb):
	return false
```

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Freezing / 1 FPS on startup | Instantiating a `MeshInstance3D` per voxel | Follow `procedural-chunk-worlds.md`: flat `PackedByteArray` + culled `ArrayMesh` per chunk |
| Seams/holes after breaking block on chunk edge | Rebuilding only the edited chunk | When `lx == 0` / `lx == SX-1` / `lz == 0` / `lz == SZ-1`, also mark the neighbor chunk dirty! |
| Inverted / invisible faces (inside-out cube) | Wrong triangle winding order in `ArrayMesh` | Godot front faces are **CLOCKWISE (CW)** when viewed from outside the block (not CCW!); verify one face per direction with a screenshot before meshing all chunks |
| Wrong blocks break at negative X/Z coords | Using `/` and `%` instead of `floori()` / `posmod()` | Use helpers from `procedural-chunk-worlds.md` |
| Texture bleeding lines around cube edges | Raw atlas UV `[0, 1]` sampling neighbor pixel | Inset tile UVs by ~0.002–0.005 (and disable mipmap bleed or use nearest filter + padding) |
| Player falls through floor on frame 1 | Player spawns before chunk `ConcavePolygonShape3D` exists | Build initial center chunk mesh + collider synchronously *before* enabling player gravity |

## 4. Game Feel / Juice / Camera

- Crisp wireframe outline around targeted block face + subtle micro-pop scale particle burst using the broken block's color.
- Distinct synthesized crunch/thud SFX for break vs. place; subtle viewmodel bob and hand swing on interact.
- Corner/vertex AO darkening (4 neighbor checks per vertex) dramatically elevates voxel visual depth with **zero** dynamic lighting cost!

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Release mouse capture cleanly on `PAUSED`/`TITLE`.
- Persist sparse block deltas + player position + seed in `user://voxel_world_save.json` (`version: 1`, skip writing under `--no-save`).
- `get_debug_state()` returns: `state`, `seed`, `player_pos`, `chunk_count`, `node_count`, `selected_block`, `target_block`, `edits_count`, `mouse_captured`.

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Budget |
|---|---|---|
| Chunk size | `16 × 32 × 16` | Flat `PackedByteArray` (`8192` bytes) |
| Active slice area | `5 × 5` chunks (`25` total) | `node_count` < `150`! |
| Reach distance (DDA) | `6.0 m` | Responsive edit reach |
| Single-chunk remesh | Immediate on player edit | Target `< 5–10 ms` |

## 7. Asset Upgrade Path

- Replace procedural colored vertex/atlas tiles with a crisp pixel-art texture atlas (`Nearest` filtering, padded tiles). Block definitions stay strictly ID-indexed so zero meshing/collision logic changes.

## 8. Acceptance Scenarios & Validation

1. **Headless math & boundary test:**
   - Assert `world_to_chunk` / `world_to_local` on `-1`, `-16`, `-17`, `0`, `15`, `16`.
   - Break a block at `(0, 10, 0)` (chunk boundary) → assert both chunk `(0, 0)` and `(-1, 0)` remesh cleanly with no empty crash.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=42`. Verify `chunk_count == 25`, `node_count < 150` (proves data-driven meshing!), player grounded on terrain (not falling below `Y = -5`).
   - Break targeted block → verify `edits_count` increments; attempt to place block inside player AABB → rejected.
   - Verify Pause releases mouse capture; capture screenshots showing hills, block highlight, and edited voxel seam.
