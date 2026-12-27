---
pattern: spawning-and-difficulty
engine_min: "4.0"
tested_with: "4.8"
---

# Spawning, Pooling & Difficulty Pattern

Shared wave-director, bounded difficulty scaling, object pooling, and performance-budget contract for Horde Survival, Tower Defense, Endless Runner, FPS Arena, and Run-and-Gun Boss Rush.

## 1. Seeded RNG & Spawn Director

- Create a dedicated `var _rng := RandomNumberGenerator.new()` and initialize from `--seed=<int>` (or `randomize()` when omitted). Never mix global `randf()` calls into gameplay spawning.
- Drive spawns from a **budget/credits curve** (or structured wave `Resource` array), not scattered `randf() < 0.02` checks inside `_process`:
  - Each wave/second grants spawn credits.
  - Enemy archetypes declare `cost`, `min_wave`, `weight`, and `max_concurrent`.
  - Cap `active_enemies` explicitly (`MAX_ACTIVE_ENEMIES`) so slow hardware never enters a death spiral.
- Enforce **minimum safe distance / reaction time** from the player when spawning (outside viewport margin in 2D, beyond sightline/reaction distance in 3D, never overlapping player collider).

## 2. Bounded Difficulty Scaling

LLM trap: multiplying speed/HP unboundedly until enemies teleport through walls or the game becomes mathematically unwinnable. Centralize named knobs with hard clamps:

| Knob | Example Clamp | Note |
|---|---|---|
| Spawn interval | `max(min_interval, base * pow(decay, tier))` | Keep >= 0.15 s or switch to batch bursts |
| Move speed | `min(max_speed, base + ramp * minutes)` | Never exceed collider width per physics tick |
| Enemy HP | `roundi(base * (1.0 + scale * wave))` | Pair with player DPS progression |
| Obstacle gap | `clampf(base - shrink, min_passable_gap, base)` | Derived from player hitbox + jump/height |

Store tuning values as `@export` properties or a dedicated `.tres` config Resource so designers/users can tweak balance without editing logic.

## 3. Object Pooling (When High-Frequency)

Pool **when spawning >15 transient entities/sec** (bullets, XP gems, horde enemies, runner segments, particles). Do not over-engineer pooling for a 5-object scene.

Mandatory lifecycle invariants:
- Maintain `_free_list: Array[Node]` and a hard cap.
- On **acquire**: parent to the scene container *before* setting `global_position`, then call `entity.reset_for_pool(params)` (`visible = true`, `process_mode = PROCESS_MODE_INHERIT`, reset HP/velocity/timers/trails/material flash, re-enable collision with `set_deferred`).
- On **release**: hide, disable collision with `set_deferred`, `process_mode = PROCESS_MODE_DISABLED`, push back to `_free_list`. **Never `queue_free()` a pooled node during play**, and **disconnect/avoid duplicate signal connections** on reuse (connect once at pool creation time!).
- On **scene restart**: clear pool references when leaving the tree so freed nodes never remain in `_free_list`.

## 4. Performance & Soak Budget

Declare measurable targets in each blueprint:
- Entity cap (e.g., 300 active enemies, 400 projectiles, 500 pickups).
- Zero unbounded node growth: after 60 s of active play and 5 restarts, `node_count` and orphan count (`Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)`) remain flat.
- For hundreds of identical non-colliding visuals (gems, debris, foliage), prefer `MultiMeshInstance2D/3D` over individual Sprite/Mesh nodes.
- Throttle expensive queries (path repathing, nearest-target searches, HUD updates) to fixed intervals (5–10 Hz) rather than every frame per entity.
