---
blueprint: horde-survival
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md, references/patterns/spawning-and-difficulty.md]
---

# Horde Survival (Auto-Attack Bullet Heaven)

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** Top-down 2D survival arena with 8-way player movement, auto-attacking weapon(s), pooled enemy hordes (2+ archetypes: chaser + tank/ranged), dropped XP gems with magnet pickup, level-up pause modal offering 3 upgrade cards (at least 4 upgrade types: damage, fire rate, projectile count, move speed/magnet/max HP), timed wave ramp ending in a mini-boss or survival timer victory (e.g., 3–5 min configurable), HUD, clean restart.
- **Non-goals:** Meta-progression shop across dozens of characters, online co-op, complex story cutscenes, 50+ weapon evolutions.
- **Definition of Done:**
  1. Sustains 250+ simultaneous enemies + pickups with flat node/orphan counts over a 60-second soak test.
  2. Level-up overlay pauses gameplay cleanly and **never** softlocks after card selection.
  3. Restarting 3× resets wave clock, weapon stats (no mutated `.tres`!), pools, XP, and level to 1.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # Game state, run timer, level-up pause, pools
├── ArenaFloor (Sprite2D / TileMapLayer) # Tiled background repeating around camera
├── EnemiesContainer (Node2D)         # Pooled enemy instances
├── ProjectilesContainer (Node2D)     # Pooled projectiles
├── PickupsContainer (Node2D)         # Pooled XP gems / heals (or MultiMesh2D visuals)
├── DamageNumbers (Node2D)            # Pooled floating text labels
├── Player (CharacterBody2D)          # Move, magnet Area2D, Hurtbox, WeaponController
│   ├── VisualRoot (Node2D)
│   ├── CollisionShape2D
│   ├── Hurtbox (Area2D)              # Layer 7
│   ├── PickupMagnet (Area2D)         # Layer 8
│   └── WeaponController (Node)       # Runtime weapon stat copies (never mutate .tres!)
├── SpawnDirector (Node)              # Seeded wave/credit spawner around viewport ring
├── Camera2D                          # Smooth follow + shake
└── UI (CanvasLayer)                  # HUD (HP, XP bar, Timer, Kills, Lv), LevelUpModal, EndOverlay
```

- **Data-driven upgrades:** Define `UpgradeDef` (`Resource`: `id`, `title`, `description`, `max_level`, `stat_key`, `delta_value`, `kind`). Copy base weapon/player stats into runtime `Dictionary` / duplicated `Resource` at run start so restarting never retains prior buffs.

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_left/right/up/down` | WASD, Arrows | Left Stick / D-pad |
| `pause` | Escape, P | Start |
| `ui_accept` / `ui_focus_*` | Enter/Space + Arrows | A / D-pad (upgrade cards!) |

### High-Performance Horde Rules

1. **Enemy steering:** Move straight toward `player.global_position` plus lightweight neighbor separation (optional spatial hash grid of cell size `64 px` so separation is $O(n)$, never $O(n^2)$). Do **not** run `NavigationAgent2D` for 300 open-field chasers.
2. **XP gem merging:** Maintain `GEM_MERGE_THRESHOLD = 150` and `GEM_HARD_CAP = 200`; merge distant/excess gems into higher-value tier 2/3 gems *before* spawning a new one so ground pickups never lag.
3. **Auto-aim targeting:** Query nearest enemy inside weapon range at fire time (not every frame). Use distance-squared (`distance_squared_to`) to avoid `sqrt`.
4. **Spawn ring:** Spawn just outside the camera viewport rectangle (`viewport_half_size + 64 px`) so enemies never pop in directly on top of the player.
5. **Level-up card selection:** Pause tree (`get_tree().paused = true`), show `LevelUpModal` (`PROCESS_MODE_ALWAYS`) with 3 unique valid upgrades, grab focus on card 1. On click/confirm: apply upgrade, close modal, `get_tree().paused = false`. Guard against empty upgrade pool (offer Heal or Gold fallback!).

```gdscript
func xp_needed_for_level(level: int) -> int:
	return roundi(10.0 + float(level - 1) * 8.0 + pow(float(level - 1), 1.35) * 3.0)
```

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Severe FPS drop past 100 enemies | `instantiate()`/`queue_free()` per shot/gem + $O(n^2)$ enemy loops | Mandatory pooling (`spawning-and-difficulty.md`), `distance_squared_to`, gem merging |
| Upgrades persist into next run after Restart | Mutating loaded `.tres` `WeaponStats` directly | Store mutable run stats on `WeaponController` or `.duplicate()` at run start |
| Softlock on Level-Up modal | Forgetting `PROCESS_MODE_ALWAYS` on modal or not unpausing on empty pool | Always provide fallback reward (e.g., +25 HP) and unpause in a single exit helper |
| Double XP / double damage on pooled entity | Reconnecting signals on pool acquire | Connect signals once on pool instantiation; only reset state in `reset_for_pool()` |
| Enemy hits drain player HP in 0.1 s | No player hurtbox i-frames during contact | Enforce `0.4–0.5 s` player i-frames (`combat-and-damage.md`) |

## 4. Game Feel / Juice / Camera

- Crisp white damage flash (instance uniform or duplicated material) + tiny knockback + floating damage numbers.
- XP gem pop-out scatter on drop, then smooth accelerating curve straight into player magnet radius with ascending pickup chime pitch (rate-limited so 20 gems do not clip audio!).
- Subtle camera zoom-out or shake on boss spawn and player hit.
- Clear visual distinction between low-tier/elite/boss enemies via size + outline/shape (not color alone).

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--seed=N`, `--autostart`, `--no-save`.
- `get_debug_state()` returns: `state`, `time_sec`, `level`, `xp`, `hp`, `kills`, `active_enemies`, `active_projectiles`, `active_gems`, `pool_stats`, `paused`, `time_scale`, `seed`, `node_count`.
- Debug hooks (`OS.is_debug_build()`): `debug_grant_xp(amount: int)`, `debug_spawn_enemy(archetype_id: String, count: int)`.
- Persist `best_time`, `best_kills`, and settings in `user://horde_save.json` (`version: 1`).
- Limit simultaneous SFX via `AudioStreamPlayer.max_polyphony` (Godot 4.3+) or cooldown gate (~40 ms per sound type).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Cap / Budget |
|---|---|---|
| Player | `100 HP`, `180 px/s`, `80 px` magnet, `0.5 s` i-frames | Base weapon: `10` dmg, `2.5/s`, `420 px` range, `650 px/s` proj |
| Enemies | Chaser (`20 HP, 90 px/s, 10 dmg`), Tank (`90 HP, 55 px/s, 20 dmg`), Ranged (`35 HP, 65 px/s, 12 dmg`) | Hard cap `300` (`credits/s = lerpf(2, 14, clampf(t/150, 0, 1))`) |
| Active projectiles / gems | Pool cap `350` proj | `GEM_MERGE_THRESHOLD = 150`, `GEM_HARD_CAP = 200` |
| Boss & Victory | Boss spawns at `150 s` (`1200 HP`, `70 px/s`, `25` dmg) | **Victory = `boss_defeated`** (`180 s` is par/soak target, not auto-win) |
| Target frame rate | 60 FPS desktop | Orphan nodes = `0` |

## 7. Asset Upgrade Path

- Keep `VisualRoot` inside Player/Enemy/Projectile scenes separate from `CollisionShape2D`. Swap primitive shapes for top-down sprites/animations without altering pools, hurtboxes, or `SpawnDirector`.

## 8. Acceptance Scenarios & Validation

1. **Soak & pool stability (headless/runtime):**
   - Run with `--autostart --seed=7` for 60 s (or accelerated ticks). Verify `active_enemies <= 300`, `active_gems <= 200`, zero script errors in `game_get_logs`, and orphan node count stays flat.
2. **Level-up & restart isolation:**
   - Grant enough XP to trigger level-up → verify `paused == true`, modal visible & focused; select card 1 → verify `paused == false` and target stat increased.
   - Restart 3× → verify `level == 1`, `kills == 0`, base weapon damage restored (no leaked buff!).
3. **Visual check:**
   - Capture screenshots of active horde combat and the level-up card modal to verify contrast and readability.
