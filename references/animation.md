# Animation — AnimationPlayer, AnimationTree, Tweens & Game Feel

## Purpose

Master animation creation and control in Godot 4.x, integrating `AnimationPlayer`, state machines via `AnimationTree`, `AnimatedSprite2D`, and polished procedural animations using `Tween`.

---

## 1. Choosing the Right Animation Tool

```mermaid
graph TD
    A[What is the animation need?] --> B{Simple 2D frame-by-frame sprites?}
    B -- Yes --> C[AnimatedSprite2D / SpriteFrames]
    B -- No --> D{Complex multi-property timeline?}
    D -- Yes --> E[AnimationPlayer]
    E --> F{Smooth state transitions or 2D/3D blending?}
    F -- Yes --> G[AnimationTree + StateMachine / BlendSpace]
    A --> H{Procedural micro-interactions in code?}
    H -- Yes --> I[create_tween()]
```

---

## 2. AnimationPlayer: Track Types

`AnimationPlayer` can animate any property on any node:
- **Property Track:** Changes positions, rotations, colors (`modulate`), shader parameters, or visibility.
- **Call Method Track:** Executes GDScript methods on precise keyframes (e.g., spawn dust particles or enable hitbox at frame 6).
- **Audio Track:** Plays sound effects perfectly synced with footsteps or attack animations.
- **Bezier Track:** Custom easing curves for cinematic motion and smooth camera movements.

---

## 3. AnimationTree: State Machine & BlendSpace

For characters with multiple state transitions (Idle, Run, Jump, Fall, Attack, Hurt):

```gdscript
extends CharacterBody2D

@onready var animation_tree: AnimationTree = %AnimationTree
@onready var state_machine: AnimationNodeStateMachinePlayback = animation_tree.get("parameters/playback")

func _ready() -> void:
    # `active` defaults to true in Godot 4, but set it explicitly if the tree was disabled
    animation_tree.active = true
    # Optional: run animation updates on physics ticks to match CharacterBody2D movement
    animation_tree.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS

func update_animation_state(input_direction: Vector2) -> void:
    # Update BlendSpace2D coordinates (for 4-way or 8-way directional animations)
    if input_direction != Vector2.ZERO:
        animation_tree.set("parameters/Idle/blend_position", input_direction)
        animation_tree.set("parameters/Walk/blend_position", input_direction)
    
    # State transitions
    if not is_on_floor():
        if velocity.y < 0:
            state_machine.travel("Jump")
        else:
            state_machine.travel("Fall")
    elif velocity.x != 0.0 or velocity.y != 0.0:
        state_machine.travel("Walk")
    else:
        state_machine.travel("Idle")
```

> `get("parameters/playback")` returns a `Variant`: annotate the typed variable (as above) instead of using `:=`, which fails under Godot 4.8's default `inference_on_variant` error. `travel()` to the state that is already active is a no-op, so it is safe to call every frame.

---

## 4. Procedural Animations with `Tween` (Godot 4)

In Godot 4, create tweens directly with `create_tween()`. The tween is automatically freed when finished or if the owning node is deleted:

### A. "Pop" / Squash & Stretch Effect (Coin Pickup, Jump Launch)
```gdscript
func play_squash_and_stretch() -> void:
    var tween := create_tween().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
    
    # Stretch Y and compress X
    tween.tween_property(self, "scale", Vector2(0.8, 1.25), 0.08)
    # Return to normal scale with elastic bounce
    tween.tween_property(self, "scale", Vector2.ONE, 0.12)
```

### B. UI Transition / Fade In with Completion Callback
```gdscript
func show_game_over_panel(panel: Control) -> void:
    panel.modulate.a = 0.0
    panel.scale = Vector2(0.8, 0.8)
    panel.visible = true
    
    var tween := create_tween().set_parallel(true).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
    tween.tween_property(panel, "modulate:a", 1.0, 0.3)
    tween.tween_property(panel, "scale", Vector2.ONE, 0.3)
    
    # Execute callback when tween finishes
    tween.chain().tween_callback(func():
        %RestartButton.grab_focus()
    )
```

### C. Damage Flash Effect
```gdscript
func play_hit_flash(sprite: CanvasItem) -> void:
    var tween := create_tween()
    # Overbright modulate requires Project Settings > Rendering > Viewport > HDR 2D
    # (rendering/viewport/hdr_2d = true); otherwise values above 1.0 are clamped.
    tween.tween_property(sprite, "modulate", Color(2.0, 2.0, 2.0, 1.0), 0.05)
    tween.tween_property(sprite, "modulate", Color.WHITE, 0.1)
```

> For a hit flash that works without HDR 2D (and on shared materials), use the shader recipe in `references/shaders.md`.

---

## 5. Optimization & Synchronization Tips

- **Animation Process Mode:** `callback_mode_process` defaults to `ANIMATION_CALLBACK_MODE_PROCESS_IDLE`. For physics-driven characters (`CharacterBody2D/3D` moved in `_physics_process`), set it to `AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS` on the `AnimationPlayer`/`AnimationTree` to prevent jitter (this replaced `playback_process_mode` from 4.0–4.1).
- **`animation_finished` Signal:** Prefer awaiting the signal over manual timers to detect animation completion, and verify which animation finished:
  ```gdscript
  animation_player.play("attack")
  var finished_anim: StringName = await animation_player.animation_finished
  if finished_anim == &"attack":
      can_act = true
  ```
  `AnimationMixer.animation_finished(anim_name)` is not emitted for looping animations (they emit `animation_looped`), and `AnimatedSprite2D.animation_finished` has no arguments — check `animated_sprite.animation` after awaiting.

---

## 6. Godot 4.6–4.8 3D Animation & VFX Additions

- **`Trail3D` (Godot 4.8+):** Built-in 3D trail renderer for sword slashes, projectiles, rockets, and magic effects. Key properties (verified against 4.8): `emitting`, `lifetime` (0.2 s default), `width` (0.3), `color`, `gradient`, `limit_mode` (`LIMIT_MODE_LIFETIME`, `LIMIT_MODE_MAX_LENGTH`, `LIMIT_MODE_MAX`), `mesh_alignment`, `material_mode`, `tiling_mode`/`tiling_multiplier`, `pin_uv`, `min_section_length`. Works with custom `spatial` shaders without third-party plugins.
  ```gdscript
  @onready var sword_trail: Trail3D = %SwordTrail
  
  func _on_swing_started() -> void:
      sword_trail.emitting = true
  
  func _on_swing_finished() -> void:
      sword_trail.emitting = false # existing sections fade out over `lifetime`
  ```
- **Reworked Inverse Kinematics (Godot 4.6+):** Modular IK solver/constraint framework as `SkeletonModifier3D` nodes — `ChainIK3D`, `TwoBoneIK3D`, `FABRIK3D`, `CCDIK3D`, `JacobianIK3D`, `SplineIK3D` — for 3D foot placement, aiming, and procedural limb adjustments.
