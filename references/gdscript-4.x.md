# GDScript 4.x — Operational Reference & Idiomatic Patterns

## Purpose

Write clean, robust, and idiomatic code for **GDScript 2.0 (Godot 4.x)**, prioritizing static typing, modern annotations, decoupled signals, and resource-driven architecture.

---

## 1. Strict Static Typing

Static typing in Godot 4 speeds up execution (bytecode optimizations), prevents errors at edit-time, and provides reliable autocompletion:

```gdscript
class_name PlayerController
extends CharacterBody2D

# Explicit and inferred typing with :=
const DEFAULT_SPEED: float = 300.0
var current_health: int = 100
var is_alive: bool = true

# Typed Arrays and Dictionaries (typed Dictionaries require Godot 4.4+)
var inventory: Array[ItemData] = []
var player_stats: Dictionary[String, int] = {} # Use plain Dictionary = {} on Godot 4.0–4.3

# Strictly typed returns and parameters
func apply_damage(amount: int, knockback_vector: Vector2 = Vector2.ZERO) -> bool:
    if not is_alive:
        return false
    
    current_health = maxi(0, current_health - amount)
    velocity += knockback_vector
    
    if current_health == 0:
        _die()
    return true

func _die() -> void:
    is_alive = false
    # Death logic
```

---

## 2. Modern GDScript 4 Annotations

Replace legacy export/onready syntax with `@` annotations:

```gdscript
extends Node2D

# Inspector Property Groups
@export_group("Movement Settings", "move_")
@export var move_speed: float = 250.0
@export_range(100.0, 1000.0, 25.0) var move_acceleration: float = 500.0

@export_group("Combat", "combat_")
@export_range(1, 100, 1) var combat_base_damage: int = 15
@export_enum("Melee", "Ranged", "Magic") var combat_attack_type: String = "Melee"

@export_group("References")
@export var character_stats: CharacterStatsResource # Custom Resource
@export_file("*.tscn") var death_effect_scene: String

# @onready references
@onready var animated_sprite: AnimatedSprite2D = $AnimatedSprite2D
@onready var health_bar: ProgressBar = %HealthBar # Scene Unique Node (%)
```

---

## 3. Signals and Callables (4.x Syntax)

In Godot 4, signals are first-class objects. Never use string names to connect or emit signals:

```gdscript
# Typed signal declaration
signal health_changed(new_health: int, max_health: int)
signal died

func _ready() -> void:
    # Direct connection to Callable method
    health_changed.connect(_on_health_changed)
    
    # Connection with flags (e.g., CONNECT_ONE_SHOT)
    died.connect(_on_died, CONNECT_ONE_SHOT)
    
    # Anonymous function (Lambda)
    $HitBox.area_entered.connect(func(area: Area2D) -> void:
        print("Hit by: ", area.name)
    )

# Modern emission with .emit()
func take_hit(damage: int) -> void:
    current_health = maxi(0, current_health - damage)
    health_changed.emit(current_health, 100)
    
    if current_health <= 0:
        died.emit()

func _on_health_changed(new_val: int, max_val: int) -> void:
    print("Health: ", new_val, "/", max_val)

func _on_died() -> void:
    queue_free()
```

---

## 4. Asynchronous Code with `await` (Godot 4 has no `yield`)

The `yield` keyword was removed in Godot 4. Always use `await`:

```gdscript
func play_attack_sequence() -> void:
    animated_sprite.play("attack_windup")
    
    # Wait for one-shot timer
    await get_tree().create_timer(0.3).timeout
    
    _spawn_hitbox()
    animated_sprite.play("attack_swing")
    
    # AnimatedSprite2D.animation_finished carries NO arguments and fires when ANY
    # non-looping animation ends; looping animations never emit it.
    await animated_sprite.animation_finished
    if animated_sprite.animation == &"attack_swing":
        animated_sprite.play("idle")
```

- `await` suspends only the calling function, never the engine or the SceneTree.
- `AnimationPlayer` (via `AnimationMixer`) emits `animation_finished(anim_name: StringName)`: capture the argument and compare it when several one-shot animations can end (`var finished: StringName = await animation_player.animation_finished`). Use a `Timer`/`create_timer()` instead when waiting on looping animations.
- Do not assume the awaited signal arrived from the animation you just started without checking; an earlier one-shot animation can finish first (or a cancelled `play()` can suppress the signal).

---

## 5. Custom Resources (Data-Driven Architecture)

Use `Resource` to store statistics, item configurations, weapons, and dialogues without polluting the `SceneTree`:

```gdscript
# ItemData.gd
class_name ItemData
extends Resource

@export var id: String = ""
@export var display_name: String = ""
@export var icon: Texture2D
@export var stack_limit: int = 99
@export var value: int = 10
```

To use in any script:
```gdscript
@export var starting_item: ItemData
```

---

## 6. Movement with `CharacterBody2D/3D`

- In Godot 4, `velocity` is a built-in property of `CharacterBody2D/3D`.
- **`move_and_slide()` takes no parameters and internally handles delta multiplication**.
- Continuous accelerations (such as gravity) **must** be multiplied by `delta`.

```gdscript
extends CharacterBody2D

@export var speed: float = 200.0
@export var deceleration: float = 1500.0 # px/s², used when there is no input
@export var jump_velocity: float = -400.0

func _physics_process(delta: float) -> void:
    # 1. Apply gravity (get_gravity() requires Godot 4.3+ and respects Area2D gravity overrides)
    if not is_on_floor():
        velocity += get_gravity() * delta
    
    # 2. Jump
    if Input.is_action_just_pressed("jump") and is_on_floor():
        velocity.y = jump_velocity
    
    # 3. Horizontal direction
    var direction := Input.get_axis("move_left", "move_right")
    if direction != 0.0:
        velocity.x = direction * speed
    else:
        # move_toward's third argument is a per-call delta, not a rate per second
        velocity.x = move_toward(velocity.x, 0.0, deceleration * delta)
    
    # 4. Execute physics movement (move_and_slide takes no parameters in Godot 4)
    move_and_slide()
```

> **Pitfall:** passing a raw speed/friction constant to `move_toward()` (without `* delta`) makes deceleration frame-rate dependent (2× faster at 120 FPS than at 60 FPS). The same applies to `Vector2.move_toward()` / `Vector3.move_toward()`.

---

## 7. Migration Table: Godot 3.x vs Godot 4.x

| Concept | Legacy | Godot 4.x (Modern) |
|---|---|---|
| Character Body | `KinematicBody2D/3D` | `CharacterBody2D/3D` |
| Body Movement | `velocity = move_and_slide(velocity, ...)` | `move_and_slide()` (uses built-in `velocity`) |
| Signal Emission | `emit_signal("health_depleted", amount)` | `health_depleted.emit(amount)` |
| Signal Connection | `connect("pressed", self, "_on_pressed")` | `pressed.connect(_on_pressed)` |
| Async Wait | `yield(get_tree().create_timer(1.0), "timeout")` | `await get_tree().create_timer(1.0).timeout` |
| Annotations | `onready var x = $X`, `export var y` | `@onready var x = $X`, `@export var y` |
| Scene Unique Nodes | `get_node("Path/To/Node")` | `%UniqueNodeName` (4.0+) |
| Input Vector | `get_action_strength("right") - get_action_strength("left")` | `Input.get_vector("left", "right", "up", "down")` (also backported to 3.2) |
| Tween Creation | `var t = Tween.new(); add_child(t)` | `var t = create_tween()` |
| Tilemaps | `TileMap` (Godot 3.x and Godot 4.0–4.2; deprecated in 4.3+) | `TileMapLayer` (4.3+) |
| Body Gravity | `ProjectSettings.get_setting("physics/2d/default_gravity")` | `get_gravity()` (4.3+) |

> Some rows (TileMap/TileMapLayer, `get_gravity()`) mark API changes *within* Godot 4 — always check the project's actual minor version before applying them.

---

## 8. Simple Save/Load (`ConfigFile` & JSON)

Use `user://` for all player save data (never write saves to `res://`, which is read-only after export):

```gdscript
const SAVE_PATH := "user://save_data.cfg"

func save_progress(high_score: int, level_index: int) -> void:
	var config := ConfigFile.new()
	config.set_value("progress", "high_score", high_score)
	config.set_value("progress", "level_index", level_index)
	var err := config.save(SAVE_PATH)
	if err != OK:
		push_error("Failed to save progress: %s" % error_string(err))

func load_progress() -> Dictionary:
	var config := ConfigFile.new()
	if config.load(SAVE_PATH) != OK:
		return {"high_score": 0, "level_index": 1}
	return {
		"high_score": config.get_value("progress", "high_score", 0),
		"level_index": config.get_value("progress", "level_index", 1),
	}
```

For larger or nested save states (inventories, quests), serialize a `Dictionary` with `JSON.stringify()` / `JSON.parse_string()` via `FileAccess.open("user://save.json", FileAccess.WRITE)`.

---

## 9. Documentation Comments & Godot 4.8 Tooling

Godot 4.8 supports admonition callouts (`[note]`, `[warning]`, `[tip]`, `[important]`) directly inside GDScript `##` documentation comments:

```gdscript
## Applies damage to the character and triggers knockback.
## [note]Uses static typing for edit-time validation.[/note]
## [warning]Must be called on the authority peer in multiplayer.[/warning]
func apply_damage(amount: int) -> void:
    pass
```

- **Symbol Renaming (4.8+):** Godot 4.8 adds experimental project-wide symbol renaming across GDScript files and scenes.
- **Variant Inference Is an Error (4.8+):** `:=` cannot infer a static type from a `Variant` value. Under Godot 4.8 defaults (`debug/gdscript/warnings/inference_on_variant = 2`), code such as `var trail := ClassDB.instantiate("Trail3D")`, `var state := animation_tree.get("parameters/playback")`, or `var value := dict.get("key")` fails to parse with *"The variable type is being inferred from a Variant value"*. Annotate explicitly (`var trail: Object = ...`, `var state: AnimationNodeStateMachinePlayback = ...`) or cast.
- **Other GDScript Changes (4.5–4.8):** 4.5 added `abstract` classes/methods and variadic arguments (`func log_all(...args: Array)`); 4.8 disallows extending a script's own inner classes (`extends InnerClass`).
- **Compatibility Notes (4.8):** `.NET` builds require **.NET 10+**; LSP `GDScriptTextDocument` removed `codeLens`, `colorPresentation`, and `foldingRange` (kept as stubs — relevant for external LSP plugins).
