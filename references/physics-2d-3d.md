# 2D/3D Physics — Operational Reference & Movement Patterns

## Purpose

Ensure precise physics control, reliable collisions, optimized raycasting, and responsive character controllers in Godot 4.x.

---

## 1. Physics Body Classification

| Body Type | Primary Use | Critical Properties |
|---|---|---|
| `CharacterBody2D/3D` | Player, NPCs, scripted enemies. | `velocity`, `move_and_slide()`, `is_on_floor()`, `floor_snap_length`. |
| `StaticBody2D/3D` | Floors, walls, non-moving geometry. | `constant_linear_velocity` (for conveyor belts). |
| `AnimatableBody2D/3D` | Moving platforms, elevators, automatic doors. | `sync_to_physics = true` (prevents jitter and crushing). |
| `RigidBody2D/3D` | Pushable crates, debris, pure physics vehicles. | `apply_central_impulse()`, `mass`, `physics_material_override`. |
| `Area2D/3D` | Triggers, checkpoints, hitboxes, gravity zones. | `monitoring`, `monitorable`, `body_entered`, `area_entered`. |

---

## 2. Collision Layers vs Collision Masks

- **Collision Layer:** *"What layer does this object exist on?"*
- **Collision Mask:** *"What layers does this object scan / collide with?"*

### Recommended Layer Matrix
- Layer 1: World / Environment (`World`)
- Layer 2: Player (`Player`)
- Layer 3: Enemies (`Enemies`)
- Layer 4: Player Projectiles (`PlayerBullets`)
- Layer 5: Enemy Projectiles (`EnemyBullets`)
- Layer 6: Pickups & Sensors (`Pickups / Triggers`)

> [!TIP]
> Name your collision layers in `Project Settings > Layer Names > 2D Physics` (or `3D Physics`) to view meaningful names in the Inspector.

---

## 3. Complete 2D Platformer Movement Controller

### Platformer Movement with Coyote Time & Jump Buffer

```gdscript
class_name PlatformerController
extends CharacterBody2D

@export_group("Horizontal Movement")
@export var max_speed: float = 240.0
@export var acceleration: float = 1200.0
@export var friction: float = 1400.0

@export_group("Jump Physics")
@export var jump_velocity: float = -380.0
@export var min_jump_velocity: float = -180.0 # Variable jump height on button release
@export var coyote_time: float = 0.12
@export var jump_buffer_time: float = 0.1

@export_group("Slopes & Snapping")
@export var snap_length: float = 8.0
@export_range(1.0, 89.0) var max_slope_angle_deg: float = 46.0

var coyote_timer: float = 0.0
var jump_buffer_timer: float = 0.0

func _ready() -> void:
    # Configure floor behaviour once (not every physics frame)
    floor_snap_length = snap_length
    floor_max_angle = deg_to_rad(max_slope_angle_deg)
    floor_stop_on_slope = true

func _physics_process(delta: float) -> void:
    # 1. Update timers (get_gravity() is built-in since Godot 4.3+ and respects Area2D gravity)
    if is_on_floor():
        coyote_timer = coyote_time
    else:
        coyote_timer = maxf(0.0, coyote_timer - delta)
        velocity += get_gravity() * delta
    
    if Input.is_action_just_pressed("jump"):
        jump_buffer_timer = jump_buffer_time
    else:
        jump_buffer_timer = maxf(0.0, jump_buffer_timer - delta)
    
    # 2. Execute Jump (with Coyote Time and Buffer)
    if jump_buffer_timer > 0.0 and coyote_timer > 0.0:
        velocity.y = jump_velocity
        jump_buffer_timer = 0.0
        coyote_timer = 0.0
    
    # Variable jump height cut
    if Input.is_action_just_released("jump") and velocity.y < min_jump_velocity:
        velocity.y = min_jump_velocity
    
    # 3. Horizontal Movement
    var input_direction := Input.get_axis("move_left", "move_right")
    if input_direction != 0.0:
        velocity.x = move_toward(velocity.x, input_direction * max_speed, acceleration * delta)
    else:
        velocity.x = move_toward(velocity.x, 0.0, friction * delta)
    
    # 4. Physics execution (floor snapping/slope settings are set once in _ready())
    move_and_slide()
```

> **Snapping note:** keep `floor_snap_length > 0` while grounded so the body sticks to slopes and stairs when walking downhill; zeroing it every airborne frame is unnecessary and can cause the character to lose the floor on small bumps. Tune it as an inspector property instead.

---

## 4. Spatial Queries & Raycasting

### Using `RayCast2D/3D` Node
```gdscript
@onready var ground_ray: RayCast2D = %GroundRay

func check_ledge() -> bool:
    return not ground_ray.is_colliding()
```

### Using Direct Space State (Code-Driven Raycast)
```gdscript
func cast_vision_ray(from_pos: Vector2, target_pos: Vector2) -> Dictionary:
    var space_state := get_world_2d().direct_space_state
    var query := PhysicsRayQueryParameters2D.create(from_pos, target_pos)
    query.collision_mask = 1 # World layer only
    query.exclude = [self]   # Ignore caster
    
    return space_state.intersect_ray(query) # Returns {position, normal, collider, shape, ...} or {}
```

---

## 5. Areas, Hitboxes & Safe Deferral

When disabling collision shapes during physics callbacks, always use `set_deferred`. Also remember that `Area2D` has no `damage` property — hitbox scripts add it, so read it dynamically (or use a shared `class_name Hitbox extends Area2D`):

```gdscript
@export var invulnerability_time: float = 1.0
@onready var hurtbox_shape: CollisionShape2D = %CollisionShape2D
var _invulnerable: bool = false

func _on_hurtbox_area_entered(hitbox: Area2D) -> void:
    if _invulnerable or not hitbox.is_in_group("enemy_attack"):
        return
    
    # hitbox.damage is not part of Area2D's API: read it dynamically and validate
    var raw_damage: Variant = hitbox.get("damage")
    if not (raw_damage is int or raw_damage is float):
        push_warning("Hitbox %s has no numeric 'damage' property" % hitbox.name)
        return
    
    _invulnerable = true
    take_damage(int(raw_damage))
    
    # Safely disable collision during physics step
    hurtbox_shape.set_deferred("disabled", true)
    await get_tree().create_timer(invulnerability_time).timeout
    
    # The attacker may have been freed, or this node removed, while awaiting
    if not is_inside_tree() or not is_instance_valid(hurtbox_shape):
        return
    _invulnerable = false
    hurtbox_shape.set_deferred("disabled", false)
```

> **Pitfall:** `hitbox.damage` on a variable statically typed as `Area2D` is not validated by the compiler (it is an unsafe dynamic lookup) and raises *"Invalid access to property or key 'damage' on a base object of type 'Area2D'"* at runtime if the hitbox has no such property. Always guard `await` resumptions that touch nodes, which may have been freed during the wait.

---

## 6. 2D/3D Navigation with `NavigationAgent`

```gdscript
extends CharacterBody2D

@export var movement_speed: float = 150.0
@onready var nav_agent: NavigationAgent2D = %NavigationAgent2D

func set_destination(target_global_pos: Vector2) -> void:
    nav_agent.target_position = target_global_pos

func _physics_process(_delta: float) -> void:
    if nav_agent.is_navigation_finished():
        velocity = Vector2.ZERO
        move_and_slide()
        return
    
    var next_path_pos := nav_agent.get_next_path_position()
    var move_dir := global_position.direction_to(next_path_pos)
    velocity = move_dir * movement_speed
    move_and_slide()
```

---

## 7. Top-Down 2D Movement Controller

For Zelda-like RPGs, shooters, or arena games where gravity is not used:

```gdscript
class_name TopDownController
extends CharacterBody2D

@export var max_speed: float = 220.0
@export var acceleration: float = 1600.0
@export var friction: float = 1800.0

func _physics_process(delta: float) -> void:
	# Input.get_vector normalizes diagonals automatically
	var input_dir := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if input_dir != Vector2.ZERO:
		velocity = velocity.move_toward(input_dir * max_speed, acceleration * delta)
	else:
		velocity = velocity.move_toward(Vector2.ZERO, friction * delta)
	move_and_slide()
```

---

## 8. Basic 3D Movement Controller (`CharacterBody3D`)

```gdscript
class_name PlayerController3D
extends CharacterBody3D

@export var speed: float = 5.0
@export var deceleration: float = 12.0 # m/s² when there is no input
@export var jump_velocity: float = 4.5

func _physics_process(delta: float) -> void:
	if not is_on_floor():
		velocity += get_gravity() * delta

	if Input.is_action_just_pressed("jump") and is_on_floor():
		velocity.y = jump_velocity

	var input_dir := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var direction := (transform.basis * Vector3(input_dir.x, 0.0, input_dir.y)).normalized()
	if direction != Vector3.ZERO:
		velocity.x = direction.x * speed
		velocity.z = direction.z * speed
	else:
		# delta keeps deceleration independent of frame rate
		velocity.x = move_toward(velocity.x, 0.0, deceleration * delta)
		velocity.z = move_toward(velocity.z, 0.0, deceleration * delta)

	move_and_slide()
```

---

## 9. 3D Physics Engine Note (Godot 4.6+ Jolt Default)

- Starting in **Godot 4.6**, **Jolt Physics** is the default 3D physics engine for new projects (replacing `GodotPhysics3D`), providing improved stability and performance. The project setting is `physics/3d/physics_engine` (`DEFAULT`, which resolves to Jolt in new projects).
- Projects upgraded from earlier versions keep `GodotPhysics3D` unless the setting is changed; inspect `physics/3d/physics_engine` in `project.godot` before assuming engine-specific behavior.
- Standard `CharacterBody3D` and `RigidBody3D` scripts remain API-compatible across both engines.
