---
blueprint: run-and-gun-boss-rush
engine_min: "4.3"
tested_with: "4.8"
scope: vertical-slice
companions: [references/patterns/game-shell.md, references/patterns/combat-and-damage.md, references/patterns/spawning-and-difficulty.md]
---

# Run-and-Gun Boss Rush (Telegraphed Phase Combat)

Archetype inspired by classic hand-drawn run-and-gun boss encounters (*Cuphead*-style mechanics). **Always generate original character names, visual themes, music, and boss concepts.**

## 0. Scope Contract, Non-Goals & Definition of Done

- **Minimum complete slice:** 1 flat/platformed boss arena featuring a **3-phase boss encounter**, crisp 8-way aim/shoot run-and-gun player (jump, dash with brief invulnerability, lock-aim), **distinct parry mechanic** (pink/high-contrast glowing projectiles or objects that bounce the player and fill a special meter), EX/Super shot when meter fills, telegraphed attack patterns, boss HP/phase progress bar (shown on defeat or top bar), instant retry button (<0.5 s), clean restart.
- **Non-goals:** Overworld map, shop of 20 charms, 15 bosses, full animation film pipeline.
- **Definition of Done:**
  1. Every boss attack executes a clear **Telegraph (≥0.45 s) → Active → Recovery** window with zero frame-0 unfair hits.
  2. Boss transitions smoothly through all 3 phases with distinct attack sets and no stuck state/orphaned projectiles.
  3. Parryable projectiles are visually unmistakable (distinct color **+ shape/glow ring**) and reward both bounce + meter fill + crisp hitstop.

## 1. SceneTree, Node Ownership & Data Flow

```text
Main (Node2D)                         # GameState, phase progress, retry latency, projectiles pool
├── Arena (Node2D)                    # Parallax backdrop, floor, optional 2–3 floating platforms
├── Player (CharacterBody2D)          # Run, jump, dash (i-frames), 8-way shoot, parry, EX meter
│   ├── VisualRoot (Node2D)
│   ├── Hurtbox (Area2D)              # Layer 7 (disabled during dash i-frames)
│   └── ParryArea (Area2D)            # Active briefly on mid-air jump press
├── Boss (Node2D)                     # Finite state machine driven by PhaseDef & AttackScheduler
│   ├── VisualRoot (Node2D)           # Phase transforms, telegraph poses, hit-flash shader
│   └── Hurtbox (Area2D)              # Layer 6
├── ProjectilesContainer (Node2D)     # Pooled player bullets & boss hazards (parryable flag!)
├── VFXContainer (Node2D)             # Muzzle sparks, explosions, parry ring, phase transition FX
└── UI (CanvasLayer)                  # Player HP pips, Special cards/meter, Boss phase bar, End/Retry
```

- **Decoupled boss scheduler:** Prefer a `_physics_process` state machine (`IDLE`, `TELEGRAPH`, `ACTIVE`, `RECOVERY`, `TRANSITION`) over lingering `await` coroutines so phase changes and restarts cancel cleanly. Enforce exact phase floors `{1: 400, 2: 200, 3: 0}` so one high-damage hit cannot skip a phase!

## 2. Core Loop, Rules & Data Contracts

### InputMap

| Action | Keyboard | Gamepad |
|---|---|---|
| `move_left/right/up/down` | WASD / Arrows | Left Stick / D-pad (8-way aim) |
| `jump` *(+ parry in air)* | Space / Z | A / Cross |
| `shoot` | J / X / Hold | X / Square / RT |
| `dash` | Shift / K | RB / B |
| `lock_aim` | C / Ctrl | LB |
| `special` | V / Enter | Y / Triangle |
| `pause` | Escape, P | Start |

### Parry Contract (Signature Feel)

- Any boss projectile/object tagged `parryable = true` carries a **distinct bright magenta/pink halo + diamond/star icon**.
- Pressing `jump` while airborne opens a generous `parry_window` (`0.18 s`). On overlap with a `parryable` hitbox:
  1. Negate player damage from that object for the frame.
  2. Disable/consume the parryable projectile (`set_deferred`).
  3. Trigger `0.07 s` crisp hitstop (`ignore_time_scale = true`) + ring VFX + chime.
  4. Bounce player upward (`velocity.y = -parry_bounce_speed`) and grant `+1.0` special meter segment.

### Phase Transition Safety

On crossing a phase HP threshold:
- Abort current attack coroutine safely (use an incrementing `_attack_token: int`; never let old `await` timers spawn stale bullets into Phase 2!).
- Clear or sweep unsafe short-range hazards, play brief transition telegraph (`0.9 s` invulnerable morph), then start next phase scheduler.

## 3. Game-Specific LLM Traps

| Symptom | Cause | Fix |
|---|---|---|
| Phase 1 bullets keep spawning during Phase 2 | Uncancelled `await` timers inside boss attack coroutines | Increment `_attack_token` on transition/death; check `if token != _attack_token: return` after every `await` |
| Unfair unavoidable damage combos | Zero telegraph or overlapping random attacks | Enforce `>= 0.45 s` telegraph + single active pattern scheduler + `1.2 s` player post-hit i-frames |
| Player loses HP while parrying a pink projectile | Separate `Hurtbox`/`ParryArea` callbacks have no guaranteed order | Route both into **one arbiter** `_resolve_enemy_projectile(proj)` guarded by an immediate `proj.consumed` flag (parry takes priority when `_parry_time_left > 0 and proj.parryable`) |
| Rapid-fire lags or leaks nodes | Unpooled bullets | Pool player shots and boss projectiles (`spawning-and-difficulty.md`) |
| Boss becomes unkillable after dash/phase transition | Hurtbox left disabled after transition | Explicitly re-enable boss hurtbox via `set_deferred` on entering active phase state |

## 4. Game Feel / Juice / Camera

- Punchy muzzle flashes, shell-like spark pops, boss hit-flash (white flash `0.04 s` without blinding full-screen strobes), billowing smoke puffs on low HP.
- Freeze-frame (`0.06–0.08 s`, clamped within `combat-and-damage.md`'s `0.03–0.08 s` using incrementing hitstop token + `create_timer(sec, true, false, true)`) on parry and final knockout (`KNOCKOUT!` banner + sparks).
- Keep arena camera locked/subtle-drift so player always reads every projectile across the entire screen.

## 5. Game Flow, UI, Input, Audio & Persistence

- Follow `references/patterns/game-shell.md`. Support `--autostart`, `--seed=N`, `--no-save`.
- **Fast Retry:** Boss rush lives on instant restart (`< 0.5 s` from retry press to active control).
- `get_debug_state()` returns: `state`, `boss_hp`, `boss_max_hp`, `boss_phase`, `attack_name`, `player_hp`, `special_meter`, `parry_count`, `active_enemy_projectiles`.
- Persist `best_time`, `best_rank` (`S/A/B/C` from HP/parries/time), and settings in `user://bossrush_save.json` (`version: 1`).

## 6. Tuning, Difficulty & Performance Budget

| Parameter | Default | Bounds |
|---|---|---|
| Player HP / speed / jump | `3` pips (`1.2 s` i-frames), `220 px/s`, `112 px` / `0.32 s` apex | Bullet: `4` dmg, `4/s`, `900 px/s` |
| Boss HP (total) | `600` (phase floors `{1: 400, 2: 200, 3: 0}`) | Target fight ~45–90 s |
| Dash speed / duration / i-frames | `680 px/s` / `0.22 s` / `0.18 s` | Cooldown `0.45 s` (1 air dash) |
| Parry / Special meter | `5` segments; bounce `420 px/s`, `+1` segment | `EX` = `1` seg (`24` dmg); `Super` = `5` seg (`120` dmg) |
| Projectile pools | Player `80`, Enemy `120` | Flat node count |

## 7. Asset Upgrade Path

- Swap placeholder geometric boss rig inside `Boss/VisualRoot` for multi-part `AnimatedSprite2D` or `AnimationPlayer` hand-drawn frames; keep attack telegraphs, hurtboxes, and parry flags driven strictly by scheduler data.

## 8. Acceptance Scenarios & Validation

1. **Scheduler & token safety (headless/runtime):**
   - Trigger Phase 1 → Phase 2 → Phase 3 transitions while an attack is mid-execution → assert old pattern stops cleanly and zero orphan attack timers fire.
2. **Runtime / MCP playtest:**
   - Launch with `--autostart --seed=9`. Verify `boss_phase == 1`, `boss_hp == boss_max_hp`.
   - Hold `shoot` while aiming toward boss → verify `boss_hp` decreases and boss flashes.
   - Inject `dash` → verify player dashes horizontally with invulnerability window.
   - Trigger parry on a `parryable` projectile → verify `parry_count` increments and `special_meter` increases.
   - Defeat boss (or reduce HP via debug call) → verify `VICTORY`, then retry 3× verifying phase resets to `1` and all enemy projectiles clear.
