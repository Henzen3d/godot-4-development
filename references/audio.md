# Audio — Players, Buses, AudioStreamRandomizer & Sound Feedback

## Purpose

Ensure immersive, dynamic, non-fatiguing audio design in Godot 4.x using audio buses, sound effects, randomization resources, and SFX pooling.

---

## 1. Audio Player Types

| Player Type | Spatial Scope | Recommended Use |
|---|---|---|
| `AudioStreamPlayer` | Global / Stereo | Background music (BGM), UI clicks, narrator voiceovers. |
| `AudioStreamPlayer2D` | Positional 2D | Footsteps, explosions, torches, enemies (distance attenuation and panning). |
| `AudioStreamPlayer3D` | Positional 3D | 3D sound effects with Doppler effect, physical attenuation, and emission cones. |

---

## 2. Audio Buses Structure

Configure audio buses in the `Audio` bottom panel of the editor:

```text
Master (0 dB)
├── Music (BGM Volume)
│   └── [Optional Effect: LowPassFilter disabled during gameplay, enabled in Pause Menu]
├── SFX (Sound Effects Volume)
│   ├── Combat
│   └── Environment (Effect: Reverb)
└── UI (Interface Volume)
```

### Controlling Volume via Code (Decibels vs Linear)
UI sliders operate on linear scale `0.0` to `1.0`. Godot handles volume in decibels (`-inf` to `0 dB`):
```gdscript
func set_bus_volume(bus_name: StringName, linear_value: float) -> void:
    var bus_idx := AudioServer.get_bus_index(bus_name)
    if bus_idx == -1:
        push_warning("Unknown audio bus: %s" % bus_name)
        return
    # linear_to_db(0.0) is -inf, so clamp and mute separately
    var clamped := clampf(linear_value, 0.0, 1.0)
    AudioServer.set_bus_mute(bus_idx, clamped <= 0.001)
    AudioServer.set_bus_volume_db(bus_idx, linear_to_db(maxf(clamped, 0.001)))
```

---

## 3. `AudioStreamRandomizer` (Anti-Fatigue Audio)

In Godot 4, use the built-in `AudioStreamRandomizer` resource in the Inspector to prevent repetitive auditory fatigue. It wraps a pool of streams and picks one per trigger (random, shuffle, or sequential `playback_mode`), adding pitch/volume variation:
- **Streams:** Add 2 to 5 sound variations (e.g., 4 distinct footstep recordings); each stream has a probability `weight`.
- **Random Pitch:** `random_pitch = 1.15` is the *largest frequency multiplier* — pitch is randomized in `[1 / 1.15, 1.15]` (about ±2.4 semitones), not ±15% in semitones. A value of `1.0` disables variation. Use `random_pitch_semitones` instead if you prefer semitones (setting one property updates the other).
- **Random Volume:** `random_volume_offset_db = 1.5` randomizes volume between `-1.5 dB` and `+1.5 dB`.

---

## 4. Native Polyphony (`max_polyphony`)

Since **Godot 4.3**, configure `max_polyphony` directly on `AudioStreamPlayer`/`AudioStreamPlayer2D/3D` (default `1`, e.g., `max_polyphony = 8`).
- Allows playing rapid repeated sounds without prematurely cutting off previous echoing audio instances.
- On Godot 4.0–4.2 there is no per-player polyphony: spawn one-shot players (as in §5) or use `AudioStreamPolyphonic`/`AudioStreamPlaybackPolyphonic`.

---

## 5. One-Shot Positional SFX Spawner

For sounds played at the position of a destroyed entity (e.g., an enemy explosion immediately calling `queue_free()`):

```gdscript
# AudioManager.gd (Autoload)
extends Node

func play_sfx_at_position(stream: AudioStream, global_pos: Vector2, bus: StringName = &"SFX") -> void:
    var player := AudioStreamPlayer2D.new()
    player.stream = stream
    player.bus = bus
    player.autoplay = true
    
    # Automatically free when audio ends
    player.finished.connect(player.queue_free)
    
    var world: Node = get_tree().current_scene
    if world == null:
        world = get_tree().root
    
    # Parent FIRST, then assign global_position: a global transform set before
    # add_child() is reinterpreted by the parent and ends up in the wrong place
    # if the parent is not at the origin.
    world.add_child(player)
    player.global_position = global_pos
```

---

## 6. Music Crossfade with `Tween`

Seamlessly blend between music tracks:

```gdscript
var _music_tween: Tween
var _current_music: AudioStream

func crossfade_to_music(new_stream: AudioStream, duration: float = 1.5) -> void:
    if new_stream == _current_music:
        return
    _current_music = new_stream
    
    # Overlapping calls would otherwise fight over the same volume_db property
    if _music_tween != null and _music_tween.is_valid():
        _music_tween.kill()
    
    _music_tween = create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
    
    # Fade out current track
    _music_tween.tween_property(%MusicPlayer, "volume_db", -40.0, duration)
    _music_tween.tween_callback(func() -> void:
        %MusicPlayer.stream = new_stream
        %MusicPlayer.play()
    )
    # Fade in new track
    _music_tween.tween_property(%MusicPlayer, "volume_db", 0.0, duration)
```

---

## 7. Godot 4.8 Audio & Web Export Improvements

- **Theme Sound Items for UI (4.8+):** Standard controls now play theme sound items on common UI events — e.g. `BaseButton` (`pressed_sound`, `hover_sound`, `focus_sound`, `pressed_disabled_sound`), `LineEdit` (`text_changed_sound`, `text_submitted_sound`, `caret_moved_sound`), `Slider`, `TabBar`, `PopupMenu`, `Tree`, `ItemList`, and `SpinBox` (see `references/ui.md`). Define them on a `Theme` with `Theme.set_sound(type, name, stream)` or per node via `add_theme_sound_override()`. Playback uses the **Master** bus by default; route it to a dedicated bus with the `Audio > Buses > GUI Theme Bus` project setting (`audio/buses/gui_theme_bus`).
- **Web Audio (4.8+):** Web exports use sample-based playback by default, which goes through the browser's Web Audio API and bypasses the Godot audio server for lower latency (even when threads are disabled). Godot 4.8 includes several robustness fixes to sample-based playback, including looping/compression issues.
