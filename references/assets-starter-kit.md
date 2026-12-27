# Godot 4.x — Starter Assets Kit (Procedural + CC0 Guide)

Keep prototypes visually readable **without bloating the skill repository** or risking copyright issues.

## Strategy: Two-Tier Asset Approach

1. **Tier 1 — Zero-Binary Procedural Props (Default for Prototypes & Benchmarks)**
   - Build stylized low-poly `Node3D` visuals in pure GDScript 2.0 (`BoxMesh`, `CylinderMesh`, `SphereMesh`, `PrismMesh`, `StandardMaterial3D`) grounded with feet/base at **`Y = 0`** and facing **`-Z`**.
   - Zero downloads, zero license risk, customizable palette per game, instant boot.
2. **Tier 2 — Curated CC0 External Packs (Keep Outside the Skill Repo)**
   - Store downloaded `.glb`, `.png`, `.ogg` packs in a **separate sibling asset repo** (e.g., `godot-4-starter-assets/`) or inside each game's `res://assets/`, never bloat `SKILL.md` installs with multi-megabyte binaries.

---

## 1. Trusted 100% CC0 Asset Sources (Safe for Redistribution & Commercial Use)

| Source | Best For | License | Notes |
|---|---|---|---|
| [Kenney.nl](https://kenney.nl/assets) | Low-poly 3D `.glb` kits (nature, city, characters, dungeon), 2D sprites, UI, SFX | **CC0** | Consistent palette/scale; ideal starter packs for Godot 4. |
| [Quaternius](https://quaternius.com/) | Rigged & animated low-poly 3D characters, monsters, trees, props (`.glb`/`.gltf`) | **CC0** | Ready-to-use `idle`/`run`/`jump`/`attack` clips. |
| [Poly Haven](https://polyhaven.com/) | PBR textures, HDRI skies, realistic props | **CC0** | Downscale textures to 1K–2K for games (never ship 8K). |
| [OpenGameArt (CC0 filter)](https://opengameart.org/) | Mixed 2D/3D/audio assets | Check **per item** | Always verify the exact item is marked **CC0** (avoid unclear licenses). |
| [Freesound (CC0 filter)](https://freesound.org/) | Sound effects & ambience | Check **per item** | Filter strictly by `Creative Commons 0`; trim & normalize to `.ogg`/`.wav`. |

> **License rule:** "Free to download" does **not** mean "free to redistribute". Only commit third-party files into a shared repo if they are explicitly **CC0 / Public Domain** (or documented compatible license) with origin URL recorded in `CREDITS-AND-LICENSES.md`.

---

## 2. Godot 4.x `.glb` Drop-In Contract (Zero Physics Rewrites)

Always mount visual models (procedural OR imported `.glb`) inside a child **`VisualRoot`**, keeping physics colliders on the parent body:

```text
Actor / Prop (CharacterBody3D / StaticBody3D / Area3D)
├── CollisionShape3D        # Gameplay truth — NEVER scaled or replaced by art!
└── VisualRoot (Node3D)     # Swap procedural prop <-> model.glb here
```

Standard orientation & scale for every starter model:
- **Units:** `1 unit = 1 meter` (`scale = Vector3.ONE`).
- **Pivot:** bottom center (`Y = 0` sits flat on the ground).
- **Forward axis:** **`-Z`** (Godot's `Vector3.FORWARD`).
- **Common animation clip names:** `idle`, `walk`, `run`, `jump`, `fall`, `attack`, `hurt`, `die`.
- **Import check:** after dropping a `.glb`, run `godot --headless --path . --import` and inspect materials/scale in the editor or via screenshot.

---

## 3. Recommended Starter Micro-Pack (Target `< 2 MB` Total)

When populating a companion `godot-4-starter-assets/` repo, prioritize these high-impact basics first:
- **Characters:** 1 simple rigged humanoid (`idle`/`run`/`jump`) + 1 simple enemy/slime.
- **Nature:** pine tree, round oak tree, rock cluster, grass tuft.
- **Props:** wooden crate, barrel, coin/gem, signpost/lamp.
- **Buildings:** simple house/cottage, watchtower/turret base.
- **Audio:** jump, coin/pickup, hit/impact, UI click, win/lose chime (`.ogg`/`.wav`).

For quick procedural prototypes, copy `procedural/starter_props.gd` from your `godot-4-starter-assets` repo into `res://src/art/` (pure GDScript, zero binary files).
