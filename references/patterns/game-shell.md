---
pattern: game-shell
engine_min: "4.0"
tested_with: "4.8"
---

# Game Shell Pattern

Shared lifecycle, restart hygiene, persistence, input, accessibility, and automated-test contract used by every blueprint. Read this instead of re-specifying menus, pause, saves, or debug hooks per game.

## 1. Canonical State Flow

```text
BOOT -> TITLE -> PLAYING <-> PAUSED
                    |
                    +-> VICTORY  -> (NEXT | REPLAY | TITLE)
                    +-> GAME_OVER -> (RETRY | TITLE)
```

- Own `state` in a single controller (`GameManager` or scene root `Main`). UI reads signals and emits intent (`start_requested`, `retry_requested`, `pause_toggled`, `title_requested`); UI never mutates score, health, or world state directly.
- Set `process_mode = Node.PROCESS_MODE_ALWAYS` **only** on the pause controller, pause/game-over overlay, and UI audio. Gameplay nodes stay `PROCESS_MODE_INHERIT` (pausable).
- Release mouse capture (`Input.mouse_mode = Input.MOUSE_MODE_VISIBLE`) whenever entering `TITLE`, `PAUSED`, `VICTORY`, or `GAME_OVER`, and restore capture only when returning to active 3D play.
- Handle `NOTIFICATION_APPLICATION_FOCUS_OUT` / `NOTIFICATION_WM_WINDOW_FOCUS_OUT` in 3D/action games by auto-pausing (unless running under `--autostart` headless tests).

## 2. Clean Restart Contract

`get_tree().reload_current_scene()` **does not** reset autoloads, `get_tree().paused`, `Engine.time_scale`, active `Tween`s on autoloads, or `Input.mouse_mode`. Every `retry` / `start_new_run` MUST execute:

```gdscript
func reset_run_state() -> void:
	Engine.time_scale = 1.0
	get_tree().paused = false
	if _active_hitstop_id != 0:
		_active_hitstop_id = 0
	score = 0
	# Reset run-scoped autoload counters, pools, and cached wave indices here.
	# Disconnect or clear any dynamic one-shot signal subscriptions before reload.
	get_tree().reload_current_scene()
```

- Verify **3–5 consecutive restarts** produce identical initial score, entity counts, and signal-listener counts (never double-firing score or SFX).
- Any hitstop timer MUST pass `process_always = true, process_in_physics = false, ignore_time_scale = true` to `get_tree().create_timer(...)`, otherwise `Engine.time_scale = 0.0` freezes the timer forever. See `references/animation.md` for tween recipes.

## 3. Input, Gamepad & Accessibility Defaults

- Declare all actions in `project.godot` `[input]` (never hardcode keycodes in gameplay scripts).
- Bind keyboard **and** gamepad inputs for primary movement, confirm, cancel/pause, and primary action (mouse-driven genres such as Chess or desktop RTS slices may mark gamepad optional when explicitly documented in their blueprint).
- Give the first button on every menu screen initial focus (`call_deferred("grab_focus")`) and keep focus neighbors navigable (see `references/ui.md`).
- Set `mouse_filter = Control.MOUSE_FILTER_IGNORE` on non-interactive HUD containers/labels so they never swallow gameplay clicks.
- Provide color-independent cues (shape, icon, pattern, or text label alongside color) and a `screen_shake_enabled` / reduced-flash toggle in settings.
- Use `Stretch Mode = canvas_items`, `Aspect = expand` (or `keep` for fixed-grid arcade games) so non-16:9 windows remain playable and readable.

## 4. Zero-Asset Boot & Audio Safety

- Every blueprint must boot cleanly with **zero external PNG/WAV/OGG/GLB downloads**: use primitive shapes, `_draw()`, `Polygon2D`, `ColorRect`, `StandardMaterial3D`, or procedural audio (`AudioStreamGenerator`).
- Make all audio triggers null-safe (`if stream != null: player.play()`). For Web exports, defer music/audio unlock until the first user input gesture (see `references/audio.md`).

## 5. Versioned, Test-Isolated Persistence

- Store saves in `user://` as JSON with an explicit schema version:
  `{"version": 1, "high_score": 0, "settings": {"master_db": 0.0, "sfx_db": 0.0, "shake": true, "fullscreen": false}}`.
- Tolerate missing files, invalid JSON, and missing keys by falling back to defaults. Never crash on corrupt saves.
- Support `--save-suffix=<name>` (or skip writing when `--no-save` is passed) so automated tests never pollute player high scores.

## 6. Benchmark & Playtest Hooks

Parse user args via `OS.get_cmdline_user_args()` (passed after `--`, e.g., `project_run` `userArgs: ["--autostart", "--seed=42"]`):

| Arg | Behavior |
|---|---|
| `--autostart` / `--skip-title` | Skip title screen and enter `PLAYING` immediately. |
| `--seed=<int>` | Seed a dedicated `RandomNumberGenerator` instance (never rely on global `randi()`). |
| `--no-save` | Read defaults and disable writing to `user://`. |

Expose a read-only snapshot method on the scene root (or guarded behind `OS.is_debug_build()`):

```gdscript
func get_debug_state() -> Dictionary:
	return {
		"state": State.keys()[state],
		"score": score,
		"seed": rng_seed,
		"paused": get_tree().paused,
		"time_scale": Engine.time_scale,
		"node_count": get_tree().get_node_count(),
	}
```

MCP runtime evaluation calls `get_debug_state()` as a single expression (no `return` keyword on the bundled `godot-mcp/` bridge). For drag/box-select or board moves where injected `mouse_click` lacks drag events, expose explicit debug hooks (`debug_play`, `debug_select_rect`, etc.) guarded by `OS.is_debug_build()`.
