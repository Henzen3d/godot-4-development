---
pattern: procedural-chunk-worlds
engine_min: "4.0"
tested_with: "4.8"
---

# Procedural Chunk Worlds Pattern

Architectural contract for editable 3D voxel/block worlds and infinite streamed chunks. Used by `voxel-sandbox-3d.md` and procedural 3D terrain systems.

## 1. Core Rule: Data, Not Nodes

**Never spawn one `MeshInstance3D` / `StaticBody3D` per block.** A `16 × 32 × 16` chunk contains 8,192 cells — as individual nodes it collapses performance immediately.

- Store each chunk's block IDs in a flat `PackedByteArray` of size `SX * SY * SZ` (indexed `x + SX * (z + SZ * y)`).
- Store loaded chunks in a `Dictionary` keyed by `Vector2i` (column chunks, e.g., `16 × 64 × 16`) or `Vector3i` (cubic chunks, e.g., `16³`).
- One `Chunk` node owns **one** `MeshInstance3D` (`ArrayMesh`), **one** `StaticBody3D` + `CollisionShape3D` (`ConcavePolygonShape3D` built from the same solid face triangles — or greedy boxes), and optional separate transparent mesh surface (water/glass).

## 2. Negative-Coordinate Math (Critical LLM Trap)

GDScript integer division truncates toward zero, and `%` preserves the negative sign. Always use `floori()` and `posmod()` when mapping world voxel coordinates to chunk coordinates + local coordinates:

```gdscript
const CHUNK_SIZE := 16

static func world_to_chunk(wx: int, wz: int) -> Vector2i:
	return Vector2i(floori(float(wx) / CHUNK_SIZE), floori(float(wz) / CHUNK_SIZE))

static func world_to_local(wx: int, wz: int) -> Vector2i:
	return Vector2i(posmod(wx, CHUNK_SIZE), posmod(wz, CHUNK_SIZE))
```

Test `-1`, `-16`, `-17`, `0`, `15`, `16` explicitly!

## 3. Exposed-Face Culling & Neighbor Remeshing

Emit a quad (2 triangles) for face direction `d` **only if** the neighbor cell `(x, y, z) + d` is air/transparent (or different opacity rule):
- For faces at local chunk boundaries (`lx == 0`, `lx == SX-1`, `lz == 0`, `lz == SZ-1`), query the **neighbor chunk** if loaded; treat unloaded borders cleanly (default skip/cull or solid) so chunk seams do not show gaps or excess faces.
- **When editing a block on a chunk border**, mark **both** the edited chunk **and** the adjacent chunk(s) dirty (`lx == 0` -> rebuild `cx - 1`, `lx == SX - 1` -> rebuild `cx + 1`, etc.)!
- Check triangle **winding order** consistently — Godot `ArrayMesh` front faces are **CLOCKWISE (CW)** when viewed from outside the block (confirmed on Godot 4.8 `BoxMesh`/`SurfaceTool`, opposite to OpenGL's CCW default!). Verify one face per direction with a screenshot before meshing all chunks, and supply explicit face normals + UVs (atlas tile inset by ~0.002 UV to avoid texture bleeding).
- Skip building `ConcavePolygonShape3D` / `ArrayMesh` surfaces when vertex count is 0 (empty chunk).

## 4. Voxel Raycast (3D DDA)

Physics raycasts return a hit point on the face *between* two voxels where float rounding flickers between the solid block and adjacent air. Prefer **Amanatides & Woo 3D DDA grid traversal** along the camera ray:
- Return `{ "hit": bool, "block": Vector3i, "normal": Vector3i, "place_pos": Vector3i }`.
- `block` = block to break; `place_pos = block + normal` = adjacent air block to place.
- Before placing a block, check its `AABB` does **not** intersect the player's collider (`AABB` check prevents trapping the player inside terrain).

## 5. Remesh Budget & Delta Persistence

- Maintain a dirty queue and cap rebuilds per frame (e.g., max 2–4 chunks/frame, or immediate for the 1–2 chunks directly edited by the player).
- Save only **modified block deltas** (sparse dictionary keyed by world coord or chunk-serialized RLE `PackedByteArray`) under `user://worlds/<name>/`, so unchanged terrain regenerates deterministically from the world seed.
