# Curated Godot 4.x Ecosystem Addons

## Policy: Zero-Dependency First

- **Prototypes, benchmarks, and blueprints:** default to **zero external addons** (built-in Godot 4.x nodes + pure GDScript 2.0) so projects stay self-contained, fast to audit, and immediately runnable.
- **Production / growing projects:** when a user asks for deep tooling (branching narrative, visual behavior trees, full unit-test runner, multi-camera blending, terrain sculpting), recommend a mature open-source addon below instead of reinventing a fragile 2,000-line subsystem from scratch.

---

## Curated Addon Table (Godot 4.x)

| Category | Addon | License | When to Recommend |
|---|---|---|---|
| **Unit Testing** | [GUT (Godot Unit Test)](https://github.com/bitwes/Gut) | MIT | Pure GDScript test suites, spies/doubles, headless CLI CI. |
| **Unit Testing** | [gdUnit4](https://github.com/MikeSchulze/gdUnit4) | MIT | GDScript + C# testing, scene runner assertions, fuzzing, IDE panel. |
| **Game AI** | [LimboAI](https://github.com/limbonaut/limboai) | MIT | High-performance C++ GDExtension Behavior Trees + HSM with visual debugger. |
| **Game AI** | [Beehave](https://github.com/bitbrain/beehave) | MIT | Pure GDScript Behavior Trees (zero native binary/export complexity). |
| **Dialogue** | [Dialogue Manager](https://github.com/nathanhoad/godot_dialogue_manager) | MIT | Branching text-based dialogue editor + runtime (RPGs, adventures, Metroidvanias). |
| **Dialogue / Quests** | [Dialogue Engine](https://github.com/Rubonnek/dialogue-engine) / [Quest Manager](https://github.com/Rubonnek/quest-manager) | MIT | Lightweight data-focused branching dialogue & quest tracking with runtime graph debug. |
| **Camera** | [Phantom Camera](https://github.com/ramokz/phantom-camera) | MIT | Cinemachine-style 2D/3D camera priority blending, follow framing, room transitions. |
| **Input** | [Input Helper](https://github.com/nathanhoad/godot_input_helper) | MIT | Runtime keyboard/gamepad device detection, prompt icons, and player key remapping. |
| **Audio** | [Event Audio](https://github.com/bbbscarter/event-audio-godot) | MIT | Lightweight decoupled fire-and-forget audio event routing. |
| **Debugging** | [Signal Lens](https://github.com/yannlemos/signal-lens) | MIT | Visual real-time debugger of signal connections and emissions in remote SceneTree. |
| **Accessibility** | [GATO (Godot Accessibility Toolkit)](https://github.com/Nokorpo/gato-godot-accessibility-toolkit) | MIT | Accessibility demos, subtitles/remapping/contrast helpers (complements 4.5+ AccessKit). |
| **2D Terrain** | [SmartShape2D](https://github.com/SirRamEsq/SmartShape2D) | MIT | Curve-based organic 2D terrain polygons with edge textures and auto-collision. |
| **3D Level Design** | [Cyclops Level Builder](https://github.com/blackears/cyclopsLevelBuilder) | MIT | In-editor CSG/blockout level greyboxing directly inside Godot 3D viewport. |
| **3D Terrain** | [HTerrain](https://github.com/Zylann/godot_heightmap_plugin) | MIT | Heightmap 3D terrain painting, LOD, holes, and grass scattering. |
| **3D Scattering** | [ProtonScatter](https://github.com/HungryProton/scatter) | MIT | Procedural placement of foliage, rocks, and props along splines/surfaces. |

> For broader discovery beyond these essentials, see [Calinou/awesome-godot](https://github.com/Calinou/awesome-godot) and the official Godot Asset Library.

---

## Safe Addon Adoption Checklist

Before adding any third-party addon to a project:

1. **Verify Godot 4.x version support:** check the addon's `plugin.cfg`, latest release tag, and whether it is pure GDScript vs. a C++ GDExtension (GDExtensions require matching binaries for every export target platform!).
2. **Preserve existing enabled plugins:** append to `[editor_plugins] enabled=PackedStringArray(...)` in `project.godot` — never overwrite existing entries.
3. **Run headless import immediately:** `godot --headless --path . --import` to confirm zero parse errors or missing `class_name` conflicts.
4. **Separate dev-only addons:** exclude editor/test-only plugins (`addons/gut/*`, `addons/gdUnit4/*`, `addons/godot_mcp_bridge/*`, `addons/signal_lens/*`) from release exports (`references/export-and-release.md`).
