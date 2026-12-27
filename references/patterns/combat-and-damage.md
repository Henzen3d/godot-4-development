---
pattern: combat-and-damage
engine_min: "4.0"
tested_with: "4.8"
---

# Combat & Damage Pattern

Reusable contract for health, hitboxes/hurtboxes, invulnerability frames (i-frames), knockback, and death lifecycle in 2D and 3D games. See `references/physics-2d-3d.md` for layer setup and raycast APIs.

## 1. Component Roles & Layer Contract

Keep damage logic **data-driven and team-filtered** via collision layers/masks — never compare node names (`if body.name == "Player"`).

| Layer | Purpose | Typical Mask |
|---|---|---|
| 1 | World / solid geometry | Entities moving with `move_and_slide()` |
| 2 | Player body | World |
| 3 | Enemy body | World |
| 4 | Player hitbox (attacks/projectiles) | Enemy hurtbox (layer 6) |
| 5 | Enemy hitbox (attacks/hazards) | Player hurtbox (layer 7) |
| 6 | Enemy hurtbox | None (passive target) |
| 7 | Player hurtbox | None (passive target) |
| 8 | Pickups / triggers | Player body (layer 2) |

- Name layers in `project.godot` (`layer_names/2d_physics/*` or `3d_physics/*`).
- Pass a typed `DamagePayload` (`amount: int`, `knockback: Vector2/3`, `hitstop_sec: float`, `source_pos`, `parryable: bool`) or read damage dynamically from the hitbox node.

## 2. Hurtbox & Invulnerability Guard

- `Hurtbox` (`Area2D`/`Area3D`) holds `health_component`, listens to `area_entered`, and validates `hitbox.is_in_group(&"hitbox")` (or typed cast `as Hitbox`).
- Gate hits with an i-frame cooldown so a single overlapping attack does not drain all HP in 1 frame:

```gdscript
var _invulnerable: bool = false

func apply_hit(amount: int, knockback: Vector2) -> bool:
	if _invulnerable or hp <= 0:
		return false
	hp = max(0, hp - amount)
	damaged.emit(amount, knockback, hp)
	if hp == 0:
		died.emit()
		return true
	_start_iframes()
	return true

func _start_iframes() -> void:
	_invulnerable = true
	await get_tree().create_timer(iframe_duration, false).timeout
	if is_instance_valid(self):
		_invulnerable = false
```

- Always check `is_instance_valid(self)` after `await`, because the node may be freed on scene reload or death.
- **Physics-callback safety:** never toggle `CollisionShape2D.disabled`, `monitoring`, or reparent/add physics bodies directly inside `area_entered` / `body_entered`. Always use `set_deferred(&"disabled", true)` or `call_deferred(...)`.

## 3. Telegraph -> Active -> Recovery (Attack Windows)

Every melee swing, projectile barrage, or boss attack separates three phases:
1. **Telegraph:** visual + audio wind-up (0.25–0.8 s), hitbox **disabled**. Fairness rule: never deal contact damage from a newly spawned attack on frame 0.
2. **Active:** hitbox enabled for crisp duration (0.08–0.3 s); track `already_hit: Dictionary` (instance IDs) so one swing hits each target once (unless explicitly multi-hit).
3. **Recovery:** hitbox disabled, attacker vulnerable or repositioning.

## 4. Feedback Hooks (Decoupled)

On `damaged` / `died`, emit signals — never couple combat math directly to camera or UI:
- **Hit flash:** white flash shader on `VisualRoot` (duplicate material per instance or use `instance uniform` so hitting one enemy does not flash all enemies! See `references/shaders.md`).
- **Hitstop:** brief `Engine.time_scale = 0.0` (0.03–0.08 s) cancelled/restored with an `ignore_time_scale = true` timer and an incrementing token so overlapping hits do not restore time prematurely.
- **Knockback:** apply impulse to owner velocity, decay smoothly in `_physics_process`.
- **Death:** disable hurtbox via `set_deferred`, emit `died` (for score/loot/camera shake), play VFX, then `queue_free()` or return to pool.

## 5. Common LLM Pitfalls

- Mutating a shared `.tres` `WeaponStats` / `EnemyStats` Resource at runtime (all instances share the change). Call `.duplicate()` or keep mutable HP/ammo on the node.
- Scaling `CollisionShape2D` instead of resizing its shape resource (breaks physics normals and raycasts).
- Calling `queue_free()` on a projectile *before* the target reads its damage payload.
