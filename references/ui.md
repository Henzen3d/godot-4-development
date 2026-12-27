# UI — Interface Systems, Layouts & Themes

## Purpose

Build responsive, gamepad/keyboard accessible, aesthetically polished user interfaces decoupled from gameplay logic in Godot Engine 4.x.

---

## 1. Containers and Layout Hierarchy

Never position interface elements using manual coordinates (`position`). Always use **Containers**:

```text
CanvasLayer (Layer = 1)
└── MarginContainer (Anchors: Full Rect | Margins: 24px)
    └── VBoxContainer
        ├── HBoxContainer (Top Bar)
        │   ├── TextureRect (Player Avatar)
        │   ├── ProgressBar (HealthBar - Size Flag: Expand Fill)
        │   └── Label (Score)
        ├── Control (Spacer - Size Flag: Expand Fill)
        └── PanelContainer (Dialogue Box / Notification)
```

### Key UI Containers
- **`MarginContainer`:** Adds consistent external padding around its children.
- **`VBoxContainer` / `HBoxContainer`:** Aligns nodes vertically or horizontally with uniform spacing (`theme_override_constants/separation`).
- **`GridContainer`:** Organizes children in fixed columns (ideal for inventory grids and shops).
- **`PanelContainer`:** Draws a background frame with a `StyleBox` around child contents.
- **`CenterContainer`:** Centers menus or popups in the middle of the screen.
- **`ScrollContainer`:** Provides scrollable viewports for long text or item lists.

---

## 2. Size Flags (Expansion Control)

For child nodes inside containers:
- **`Shrink Begin / Center / End`:** Occupies only the minimum required size.
- **`Fill`:** Fills available allotted space without requesting extra room.
- **`Expand + Fill`:** Requests all remaining space from the parent container and expands to fill it.

---

## 3. Mouse Filters and Input Consumption

Click behaviors of `Control` nodes are determined by `mouse_filter`:

| Mode | Effect | Recommended Use |
|---|---|---|
| `STOP` (Default) | Consumes the mouse event; does not pass it down to lower nodes or gameplay. | `Button`, `Slider`, `LineEdit`. |
| `PASS` | Responds to the event, but allows parent container to receive it as well. | Clickable list items. |
| `IGNORE` | Transparent to mouse events; clicks pass through to the game world. | `Label`, background `TextureRect`, fullscreen `MarginContainer`. |

> [!WARNING]
> If game clicks are not registering, check if a fullscreen `MarginContainer` or `Control` is set to `mouse_filter = STOP`. Change it to `IGNORE`.

---

## 4. Focus Navigation for Gamepad & Keyboard

For native controller (Xbox, PlayStation) and keyboard navigation:

```gdscript
extends Control

func _ready() -> void:
    # Ensure first button receives initial focus when menu opens
    %StartButton.grab_focus()
    setup_focus_neighbors()

func setup_focus_neighbors() -> void:
    # Explicit focus neighbors (only needed when automatic order is not what you want).
    # The NodePath is relative to the control that owns the property; get_path_to()
    # builds a robust relative path. It requires both nodes to be inside the SceneTree,
    # so call it from _ready() or later (calling before add_child() errors).
    %StartButton.focus_neighbor_bottom = %StartButton.get_path_to(%OptionsButton)
    %OptionsButton.focus_neighbor_top = %OptionsButton.get_path_to(%StartButton)
    %OptionsButton.focus_neighbor_bottom = %OptionsButton.get_path_to(%QuitButton)
    %QuitButton.focus_neighbor_top = %QuitButton.get_path_to(%OptionsButton)
```

> **Godot 4.8 focus strategy:** projects newly created in 4.8 default `gui/common/auto_focus_strategy` to the new **Balloon** strategy, which resolves focus neighbors by on-screen position for more consistent keyboard/gamepad navigation. If automatic focus order differs from what you expect, either set that project setting or assign explicit `focus_neighbor_*` paths as above.

> **Focus conventions:** set `focus_mode = Control.FOCUS_ALL` on custom clickable controls (panels/labels need `FOCUS_NONE`), and restore focus to a sensible button when closing popups or returning from gameplay to a menu with `grab_focus()`.

---

## 5. Styling with `StyleBoxFlat` and Themes

Create modern UI buttons and panels via code or `.tres` themes:

```gdscript
func apply_custom_button_style(button: Button) -> void:
    var style_normal := StyleBoxFlat.new()
    style_normal.bg_color = Color("#1e293b") # Dark slate
    style_normal.corner_radius_top_left = 8
    style_normal.corner_radius_top_right = 8
    style_normal.corner_radius_bottom_left = 8
    style_normal.corner_radius_bottom_right = 8
    style_normal.content_margin_left = 16.0
    style_normal.content_margin_right = 16.0
    
    var style_hover := style_normal.duplicate() as StyleBoxFlat
    style_hover.bg_color = Color("#3b82f6") # Accent blue
    
    button.add_theme_stylebox_override("normal", style_normal)
    button.add_theme_stylebox_override("hover", style_hover)
    button.add_theme_color_override("font_color", Color.WHITE)
```

---

## 6. Multi-Resolution Display Settings

Under `project.godot > display/window/stretch`:
- **`mode`**:
  - `canvas_items`: Recommended for 2D HD/4K or 3D games (UI and vector text render at native monitor resolution).
  - `viewport`: Recommended for Pixel Art games with fixed low internal resolution (e.g., 320x180).
- **`aspect`**:
  - `keep`: Preserves aspect ratio with letterboxing (e.g., 16:9 on 21:9 displays).
  - `expand`: Allows viewport or UI to expand and fill available screen width/height.

---

## 7. Layer Stacking with `CanvasLayer`

- **Layer 1:** Main HUD (health bar, ammo, radar).
- **Layer 5:** Dialogue boxes, subtitles, tooltips.
- **Layer 10:** Pause Menu (`process_mode = PROCESS_MODE_ALWAYS`).
- **Layer 100:** Screen transitions (black fade in/out), loading screens, FPS debugger overlay.

---

## 8. Theme Sound Items for UI (Godot 4.8+)

Godot 4.8 adds **sound theme items**: controls automatically play them on common UI events, removing boilerplate `AudioStreamPlayer` wiring. Sounds are defined per theme type (like icons/styleboxes):

| Control | Theme sound items (4.8) |
|---|---|
| `BaseButton` (`Button`, `CheckBox`, `CheckButton`, …) | `pressed_sound`, `hover_sound`, `focus_sound`, `pressed_disabled_sound` |
| `LineEdit` | `text_changed_sound`, `text_submitted_sound`, `caret_moved_sound`, `caret_move_rejected_sound`, `text_change_rejected_sound`, `focus_sound` |
| `Slider` | `drag_started_sound`, `drag_ended_sound`, `value_changed_sound`, `value_change_rejected_sound`, `focus_sound` |
| `TabBar` / `TabContainer` | `pressed_sound`, `hover_sound`, `focus_sound`, `pressed_disabled_sound`, `drag_started_sound`, `drag_ended_sound` |
| `PopupMenu` | `item_activated_sound`, `item_activated_disabled_sound`, `item_hovered_sound` |
| `Tree` / `ItemList` | `item_selected_sound`, `item_hovered_sound`, `focus_sound` (+ `item_selected_disabled_sound` on `ItemList`) |
| `SpinBox` | `pressed_sound`, `pressed_disabled_sound`, `focus_sound` |

```gdscript
# Per-node override (simplest; also available as "theme_override_sounds/..." in .tscn)
const CLICK_SFX: AudioStream = preload("res://audio/ui_click.ogg")

func _ready() -> void:
    %StartButton.add_theme_sound_override("pressed_sound", CLICK_SFX)
    %StartButton.add_theme_sound_override("hover_sound", CLICK_SFX)

# Or define sounds once on a Theme resource shared by the whole UI:
func setup_theme_sounds(theme: Theme, click: AudioStream) -> void:
    theme.set_sound("Button", "pressed_sound", click)
    theme.set_sound("Button", "hover_sound", click)
```

- **Routing:** theme sounds play on the `Master` bus by default. To give the player a separate UI volume slider, set **Project Settings → Audio → Buses → GUI Theme Bus** (`audio/buses/gui_theme_bus`) to a dedicated bus (e.g., `UI`).
- Query them at runtime with `Theme.get_sound_list(type)` / `Control.get_theme_sound(name)`.

---

## 9. Godot 4.8 UI Quick Notes

- **Resize font to fit:** `Label.resize_font_to_fit` and `RichTextLabel.resize_font_to_fit` (4.8+) shrink the font size automatically when text would overflow its rect — useful for localized strings and user-generated names. Check the companion minimum-font-size property in the Inspector to avoid unreadable text.
- **`SpinBox.format`:** 4.8 adds the `format` property (printf-style, e.g. `"%.1f s"`) and deprecates `prefix`/`suffix`.
- **Built-in fullscreen toggle:** new 4.8 projects ship the built-in `ui_toggle_fullscreen` action (Alt+Enter; Ctrl+Cmd+F on macOS). Disable it with `display/window/size/enable_toggle_fullscreen_shortcut` or rebind the action instead of writing a custom F11 handler.

---

## 10. Localization / Internationalization (I18n)

- Use stable translation keys (e.g., `"UI_PLAY"`, `"HUD_SCORE_FMT"`) with `tr()` / `tr_n()` backed by `.csv` or `.po` files registered under **Project Settings → Localization → Translations**.
- Switch languages at runtime via `TranslationServer.set_locale("pt_BR")`. `Label`, `Button`, and similar `Control` text properties update automatically when `auto_translate_mode` is enabled.
- **Never concatenate localized fragments** (avoid `tr("SCORE") + ": " + str(score)`). Use format placeholders (`tr("HUD_SCORE_FMT") % score`) so word order adapts cleanly across languages.
- Test layouts with **+30% longer strings** (e.g., PT-BR or DE) and pair flexible `Container`s with `Label.resize_font_to_fit` (4.8+) to prevent clipping or overlap.
