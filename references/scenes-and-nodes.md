# Scenes, Nodes, SceneTree & Signals — Architectural Patterns

## Godot Mental Model

In Godot, an application is a dynamic tree of **Nodes** organized into **Scenes** (reusable sub-trees stored on disk as `.tscn`). Composition replaces rigid inheritance: entities are composed of specialized nodes (physics, collisions, sprites, audio, timers).

---

## 1. The Golden Rule: "Call Down, Signal Up"

To keep scenes modular, testable, and decoupled:

```mermaid
flowchart TD
    P[Parent Node / Manager] -- "Calls methods / Modifies properties (Call Down)" --> C[Child Node / Component]
    C -- "Emits Signals (Signal Up)" --> P
```

- **Parents call methods on children:** `health_bar.set_value(player_health)` or `weapon.fire()`.
- **Children never call `get_parent().method()`:** Instead, child nodes emit signals (`health_depleted.emit()`), and the parent connects and responds to those signals.

---

## 2. Complete Node Lifecycle

```text
1. _init()                -> In-memory instantiation (ResourceLoader or .new()).
2. _enter_tree()          -> The node just entered the SceneTree.
3. _ready()               -> All child nodes have run _ready() first (bottom-up order).
4. _process(delta)        -> Called every rendered graphics frame (variable delta).
5. _physics_process(delta)-> Called at fixed physics engine intervals (60 Hz by default).
6. _input(event)          -> Intercepts inputs before the UI.
7. _unhandled_input(event)-> Intercepts inputs not consumed by the UI (ideal for gameplay).
8. _exit_tree()           -> The node was removed from the tree (cleanup & deallocation).
```

> [!TIP]
> Use `_unhandled_input(event)` for player controls. This prevents characters from shooting or jumping when the player clicks on menus or interacts with UI buttons.

---

## 3. Node Access: `%SceneUniqueNodes` vs `@export`

Avoid brittle paths like `$Root/VBoxContainer/Panel/HealthBar`. Prefer:

### A. Scene Unique Nodes (`%`)
Mark the node in the editor as *"Access as Unique Name"*:
```gdscript
@onready var health_bar: ProgressBar = %HealthBar
@onready var score_label: Label = %ScoreLabel
```
*Advantage:* If you reorganize container hierarchies, the reference remains valid within that scene.

### B. Dependency Injection via `@export`
For external references or configurable sibling nodes:
```gdscript
@export var target_marker: Marker2D
@export var audio_player: AudioStreamPlayer2D
```

---

## 4. Signal Bus Pattern (Global Event Bus)

For communication between distant systems (e.g., an Enemy dies and the HUD updates the score without either knowing about the other):

1. Create an autoload script `Events.gd` (registered in `Project Settings > Autoloads`):
```gdscript
# Events.gd (Autoload Singleton)
extends Node

signal enemy_defeated(points: int, position: Vector2)
signal player_health_updated(current: int, maximum: int)
signal game_paused(is_paused: bool)
```

2. The emitter (e.g., `Enemy.gd`):
```gdscript
func _die() -> void:
    Events.enemy_defeated.emit(100, global_position)
    queue_free()
```

3. The receiver (e.g., `ScoreManager.gd` or `HUD.gd`):
```gdscript
func _ready() -> void:
    Events.enemy_defeated.connect(_on_enemy_defeated)

func _on_enemy_defeated(points: int, _pos: Vector2) -> void:
    current_score += points
    %ScoreLabel.text = "Score: %d" % current_score
```

---

## 5. Dynamic Instantiation & Safe Spawning

When spawning projectiles, enemies, or visual effects:

```gdscript
const BULLET_SCENE: PackedScene = preload("res://scenes/bullet.tscn")

func shoot() -> void:
    var bullet_instance := BULLET_SCENE.instantiate() as Node2D
    if bullet_instance == null:
        return
    
    # Add to the world first (never to the player if bullet must move independently).
    # current_scene can be null during transitions, so fall back to the tree root.
    var world: Node = get_tree().current_scene
    if world == null:
        world = get_tree().root
    world.add_child(bullet_instance)
    
    # Set the GLOBAL transform only after parenting: global_position is computed
    # from the parent's transform, so a value assigned before add_child() is
    # reinterpreted by the new parent and lands in the wrong place.
    bullet_instance.global_position = %MuzzleMarker.global_position
    bullet_instance.rotation = global_rotation
```

> **Pitfall (2D/3D and audio nodes):** setting `global_position` *before* `add_child()` to a parent that is not at the origin/identity transform produces a wrong final position. Add the child first, then assign `global_position`/`global_rotation`/`global_transform` (or use `top_level = true` / `reparent()` when the node must keep its exact transform).

---

## 6. Scene Switching (Synchronous vs Asynchronous Background Loading)

### Simple Switch (Quick screens / Menus)
```gdscript
get_tree().change_scene_to_file("res://scenes/main_menu.tscn")
```

`change_scene_to_file()` / `change_scene_to_packed()` are deferred: the new scene is attached at the end of the current frame. Errors loading the scene are returned (`Error`) by `change_scene_to_file()` — check the return value in menus and logs.

### Background Threaded Loading (Heavy Levels)
```gdscript
const LEVEL_SCENE_PATH := "res://scenes/level_01.tscn"

var _loading: bool = false
var _scene_path: String = ""

func start_loading(scene_path: String = LEVEL_SCENE_PATH) -> void:
    if _loading:
        return
    _scene_path = scene_path
    _loading = true
    var err := ResourceLoader.load_threaded_request(_scene_path)
    if err != OK:
        _loading = false
        push_error("Failed to request scene load: %s" % error_string(err))

func _process(_delta: float) -> void:
    if not _loading:
        return
    
    var progress: Array = []
    var status := ResourceLoader.load_threaded_get_status(_scene_path, progress)
    match status:
        ResourceLoader.THREAD_LOAD_IN_PROGRESS:
            if not progress.is_empty():
                %LoadingBar.value = progress[0] * 100.0
        ResourceLoader.THREAD_LOAD_LOADED:
            # Flip the guard BEFORE switching so this branch runs only once
            _loading = false
            var packed_scene := ResourceLoader.load_threaded_get(_scene_path) as PackedScene
            if packed_scene == null:
                push_error("Loaded resource is not a PackedScene: %s" % _scene_path)
                return
            get_tree().change_scene_to_packed(packed_scene)
        ResourceLoader.THREAD_LOAD_FAILED, ResourceLoader.THREAD_LOAD_INVALID_RESOURCE:
            _loading = false
            push_error("Failed to load scene: %s (status %d)" % [_scene_path, status])
```

> Without the `_loading` guard, `change_scene_to_packed()` would be called on every frame while the status stays `THREAD_LOAD_LOADED`; without the failure branches, a missing/corrupt scene leaves the loading screen hanging forever. Also check `progress.is_empty()` before reading `progress[0]`.

---

## 7. Groups (Organization & Batch Execution)

Use groups for logical categorization:
- In Editor: *Node > Groups* tab.
- In Code:
  ```gdscript
  add_to_group("hazards")
  
  if area.is_in_group("player_hitbox"):
      apply_damage()
  
  # Call method on all nodes in a group
  get_tree().call_group("enemies", "alert_target", player_position)
  ```

---

## 8. Safe Pause Handling (`get_tree().paused`)

Setting `get_tree().paused = true` freezes every node whose `process_mode` is `PROCESS_MODE_PAUSABLE` (the default via `INHERIT`). If your Pause Menu is pausable too, the player gets locked out and cannot unpause.

- Set the **Pause Menu** node (and any pause-controller node) to **`process_mode = Node.PROCESS_MODE_ALWAYS`** (or `PROCESS_MODE_WHEN_PAUSED`).
- Leave gameplay nodes (player, enemies, spawners, `Camera2D` shake) on `PROCESS_MODE_PAUSABLE` / `PROCESS_MODE_INHERIT` so they freeze cleanly.
- If you create a `Tween` while the game is paused (e.g., menu fade-in), call `tween.set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)` so it keeps animating.

```gdscript
# PauseMenu.gd (set process_mode = PROCESS_MODE_ALWAYS in Inspector or _ready)
extends CanvasLayer

func _ready() -> void:
    process_mode = Node.PROCESS_MODE_ALWAYS
    visible = false

func _unhandled_input(event: InputEvent) -> void:
    if event.is_action_pressed("ui_cancel"):
        toggle_pause()

func toggle_pause() -> void:
    var should_pause := not get_tree().paused
    get_tree().paused = should_pause
    visible = should_pause
```

---

## 9. `Camera2D` Setup & Screen Shake

Use `Camera2D.offset` (not `position`) for screen shake so you never fight camera tracking or smoothing:

```gdscript
# GameCamera2D.gd (attached to a Camera2D node)
extends Camera2D

@export var decay_rate: float = 5.0
var _shake_strength: float = 0.0
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
    _rng.randomize()

func add_shake(strength: float) -> void:
    _shake_strength = maxf(_shake_strength, strength)

func _process(delta: float) -> void:
    if _shake_strength > 0.01:
        offset = Vector2(
            _rng.randf_range(-_shake_strength, _shake_strength),
            _rng.randf_range(-_shake_strength, _shake_strength)
        )
        _shake_strength = lerpf(_shake_strength, 0.0, decay_rate * delta)
    elif offset != Vector2.ZERO:
        _shake_strength = 0.0
        offset = Vector2.ZERO
```

> Always shake `offset`, leave `position_smoothing_enabled = true` for smooth player follow, and keep `process_mode` pausable so shaking freezes cleanly when the game pauses.
