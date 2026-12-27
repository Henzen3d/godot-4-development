---
blueprint: fps-arena-3d
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md, references/patterns/pathfinding-and-navigation.md]
---

# 3D FPS Arena (First-Person Wave Shooter)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** Enclosed 3D arena with cover pillars & `NavigationRegion3D`, smooth mouselook first-person controller (`CharacterBody3D` + yaw/pitch pivot), 2 weapons (hitscan rifle/pistol + burst/shotgun or projectile launcher) with reload & ammo, 2 enemy archetypes (melee rusher + ranged attacker using `NavigationAgent3D`), wave progression (e.g., 5 waves + victory), crosshair hit markers, HP/ammo/wave HUD, pause releasing mouse capture, clean restart.
- **Non-goals:** Open-world streaming, multiplayer netcode, 15 weapons, complex IK animations.
- **Definition of Done:**
  1. Mouse captures cleanly on `PLAYING` and **always** releases on `PAUSED`, `VICTORY`, `GAME_OVER`, and `TITLE`.
  2. Center-screen raycast hits align precisely with the crosshair (no offset barrel mismatch!).
  3. Enemies navigate around arena cover pillars without clipping through walls or stacking on 1 point.
  4. Restarting resets waves, ammo, HP, enemy pool, and mouse capture cleanly.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node3D)                         # GameState, wave manager, score, mouse-mode ownership
├── WorldEnvironment                  # Readable lighting + sky/fog
├── DirectionalLight3D
├── Arena (Node3D)                    # NavigationRegion3D wrapping floor, walls, cover obstacles
├── EnemiesContainer (Node3D)         # NavigationAgent3D enemies (VisualRoot + CollisionShape3D)
├── VFXContainer (Node3D)             # Pooled impact sparks, tracers, muzzle flashes
├── Player (CharacterBody3D)          # XZ movement, jump, gravity, Hurtbox
│   ├── CollisionShape3D              # CapsuleShape3D (height ~1.8m)
│   ├── Head (Node3D)                 # Pitch rotation clamped to [-80°, +80°]
│   │   ├── Camera3D                  # Hitscan RayCast3D originates strictly here!
│   │   └── WeaponRig (Node3D)        # Viewmodel mesh/GLB, recoil/bob tween, muzzle point
│   └── Hurtbox (Area3D)              # Layer 7
└── UI (CanvasLayer)                  # Crosshair + hit marker, HP, Ammo/Reload, Wave, Pause/End
```

- **Note on Godot 4.6+ Jolt default:** verify `CharacterBody3D` slope/step settings and never scale `CollisionShape3D` non-uniformly.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard / Mouse | Gamepad |
|---|---|---|
| `move_left/right/forward/back` | WASD | Left Stick |
| `jump` | Space | A / Cross |
| `fire` | Left Mouse | RT |
| `reload` | R | X / Square |
| `weapon_next` / `weapon_1` / `weapon_2` | Scroll, 1, 2 | Y / Triangle |
| `pause` | Escape, P | Start |

### Mouselook & Hitscan Alignment

- Apply **yaw** (`rotation.y`) to `Player` root and **pitch** (`rotation.x`, clamped `[-1.4, 1.4]` rad) to `Head` inside `_unhandled_input` (`InputEventMouseMotion`). Never roll camera!
- Cast hitscan ray from `Camera3D.global_position` along `-Camera3D.global_transform.basis.z` (using `PhysicsRayQueryParameters3D` with player RID excluded, hitting World + Enemy Hurtbox layers). Render visual tracer from `WeaponRig/Muzzle` to the **hit point** so shots feel tactile and always match the crosshair.
- Add gamepad right-stick look option with deadzone for controller playability.

### Enemy Navigation

- Wait 1 `physics_frame` after scene load before calling `NavigationAgent3D.get_next_path_position()` (`pathfinding-and-navigation.md`).
- Bake `NavigationRegion3D` cleanly around arena cover geometry (agent radius matches enemy collider radius!).
- Ranged enemies require a `RayCast3D` **line-of-sight check** before firing (do not shoot straight through solid pillars!).

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Mouse stays trapped after Pause or Game Over | Forgetting to switch `Input.mouse_mode` on state exit | Centralize `mouse_mode` inside `GameShell` state setter (`CAPTURED` only in `PLAYING`) |
| Camera flips upside down when looking up | Unclamped pitch rotation | Clamp `Head.rotation.x` to `deg_to_rad(-80)..deg_to_rad(80)` |
| Shots miss what crosshair points at | Raycasting from weapon muzzle instead of camera center | Raycast from `Camera3D` center; draw tracer visually from muzzle to hit point |
| Enemies walk straight into pillars or freeze | Unbaked `NavigationRegion3D` or missing 1-frame wait | Verify baked `NavigationMesh` resource exists + throttle repathing |
| Reload finishes after swapping weapon & fills wrong mag | Uncancelled `await` reload timer | Cancel reload timer token on weapon switch or death |

## 4. Game Feel / Juice / Camera

- Procedural weapon bob while moving, punchy recoil kickback + quick recovery tween, muzzle light flash (0.05 s).
- Crosshair hit marker flash (and distinct sound/color for headshot or kill).
- Damage direction vignette/indicator when hit from behind/side; brief screen shake on blast/damage.
- Impact sparks & decals (capped pool) at hit normal.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- `get_debug_state()` returns: `state`, `wave`, `enemies_remaining`, `hp`, `ammo`, `weapon_index`, `reloading`, `player_pos`, `kills`, `mouse_captured`.
- Persist `best_wave`, `best_score`, and `mouse_sensitivity` in `user://fps_arena_save.json` (`version: 1`).
- Expose mouse sensitivity slider + invert-Y toggle in Pause/Settings!

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Note |
|---|---|---|
| Walk speed / jump | `7.5 m/s` / `4.8 m/s` | Crisp arena pacing |
| Player HP | `100` (`0.4 s` melee i-frames) | Optional medkit drop between waves |
| Weapon 1 (Carbine) | `20` dmg, `0.11 s` rate, `24` mag | Reliable hitscan |
| Weapon 2 (Scatter) | `8 × 10` dmg, `0.65 s` rate, `6` mag | Close-range punch |
| Waves (slice) | `5` waves (`5 → 18` enemies) | Cap active enemies `<= 25` |

## 7. Asset Upgrade Path (Tripo 3D / Blender `.glb`)

- Mount enemy `.glb` models inside `Enemy/VisualRoot` (feet at `Y=0`, facing `-Z`) and weapon viewmodels inside `Head/WeaponRig`. Collision capsules, raycasts, and `NavigationAgent3D` radii stay untouched.

## 8. Acceptance Scenarios & Validation

1. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=3`. Verify `state == "PLAYING"`, `wave == 1`, `enemies_remaining > 0`.
   - Inject `pause` → verify `paused == true` AND `mouse_captured == false` (`Input.MOUSE_MODE_VISIBLE`). Unpause → `paused == false`.
   - Aim/raycast at enemy or fire → verify `ammo` decrements; press `reload` → verify `reloading == true` then mag refills.
   - Kill/damage test and 3× restart → verify `wave == 1`, `hp == 100`, `kills == 0`, zero errors in `game_get_logs`.
   - Capture screenshots of arena sightlines, crosshair/HUD, and wave combat.
