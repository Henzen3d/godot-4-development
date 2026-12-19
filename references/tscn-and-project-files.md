# Safe Editing for `.tscn`, `.uid`, and `project.godot`

## Purpose

When editing Godot 4.x projects **without** an active MCP server (direct file editing), most broken scenes come from malformed `.tscn` headers, mismatched `ext_resource` / `sub_resource` IDs, or deleted `.uid` sidecar files. Follow these rules before modifying text-based engine files.

---

## 1. Standard Project Folder Layout

Keep new projects clean and predictable so both humans and AI agents can navigate quickly:

```text
res://
├── project.godot
├── assets/          # Sprites, tilesets, 3D models, fonts, audio
├── scenes/          # Reusable .tscn scenes (player, enemies, levels, ui)
├── scripts/         # Standalone .gd scripts and autoload singletons
└── resources/       # Custom .tres resources (items, stats, themes)
```

---

## 2. Editing `.tscn` Files Safely

1. **Always inspect the full `.tscn` first** before inserting or changing nodes.
2. **`load_steps` is deprecated (Godot 4.6+):** the current header is simply `[gd_scene format=3 uid="uid://..."]` (or `[gd_resource type="..." format=3 uid="..."]` for `.tres`); Godot 4.6+ no longer writes `load_steps`, and the 4.8 docs state it "is now deprecated and should be ignored if present". In files saved by Godot 4.5 and earlier, `load_steps` is expected to equal `ext_resource` count + `sub_resource` count + 1 when you add/remove those blocks; the engine still loaded files with a wrong value (it only skewed loading-bar estimates), but keeping it accurate avoids noisy diffs. For new hand-written files, omit it.
3. **Never invent `uid://` strings**: if creating a brand-new `.tscn` or referencing a newly created script/resource without a UID yet, omit `uid="..."` and let Godot generate and save it on the next editor open/reimport.
4. **Match resource IDs exactly**: every `ExtResource("id")` and `SubResource("id")` referenced by a node must match an existing `[ext_resource ... id="id"]` or `[sub_resource ... id="id"]` header.
5. **Preserve parent paths**:
   - The root node has **no** `parent=` attribute.
   - Direct children of the root use `parent="."`.
   - Nested children use relative paths such as `parent="Sprite2D"` or `parent="UI/HUD"`.
6. **Leave `unique_id` attributes to Godot (4.6+):** the editor now writes `unique_id=<int>` on `[node ...]` entries. New hand-authored nodes may omit it; never copy an existing `unique_id` onto another node.
7. **Avoid hand-authoring complex binary-backed meshes, skeletons, or `TileMapLayer` data**: create those in the Godot editor (or via MCP) and attach/edit their `.gd` scripts in text.

Example of a minimal, valid Godot 4.8 scene (no `load_steps`):

```text
[gd_scene format=3]

[ext_resource type="Script" path="res://scripts/player.gd" id="1_player"]

[sub_resource type="CircleShape2D" id="CircleShape2D_body"]
radius = 12.0

[node name="Player" type="CharacterBody2D"]
script = ExtResource("1_player")

[node name="CollisionShape2D" type="CollisionShape2D" parent="."]
shape = SubResource("CircleShape2D_body")
```

---

## 3. Handling `.uid` Sidecar Files (Godot 4.4+)

Starting in Godot 4.4, Godot creates `.uid` sidecar files alongside **scripts** (`.gd.uid`) and **shaders** (`.gdshader.uid`). Scenes and resources (`.tscn`, `.tres`) do **not** get sidecars: their UID lives inside the file header (`uid="uid://..."`), and imported assets keep theirs in the `.import` file. All of these UIDs let Godot track references when files are moved or renamed.

- **Commit `.uid` files to Git** alongside their source files.
- **Never delete, rename, or manually fabricate `.uid` contents** when refactoring.
- When moving a script inside an AI workflow, move its matching `.gd.uid` file together (or prefer renaming inside the Godot FileSystem dock).

---

## 4. Editing `project.godot` & `InputMap`

- Read `project.godot` before editing and preserve unrelated sections (especially `[rendering]`, `[display]`, and `[autoload]`).
- When adding `InputMap` actions manually under `[input]`, prefer defining the action cleanly or instructing the user to verify the keybinding in **Project → Project Settings → Input Map** if complex joypad/event descriptors are needed.
- Always check `config/features` under `[application]` to confirm the project's Godot minor version (e.g., `PackedStringArray("4.8", "Forward Plus")`).

---

## 5. Safe Quick Verification Checklist

After text edits to `.tscn`, `.gd`, or `project.godot`:

1. Confirm all `res://` paths exist on disk.
2. Confirm every `ExtResource` / `SubResource` ID resolves cleanly.
3. Confirm no duplicate node names exist under the same parent.
4. If the Godot executable is available, run headless checks (all exit after printing errors to stderr):
   - `godot --headless --path <project_dir> --import` — editor import pass; refreshes the `class_name` cache, `.uid`/`.import` files, and reports broken resources/scenes. Run it first in fresh checkouts so `class_name` types resolve.
   - `godot --headless --path <project_dir> --check-only --script res://scripts/player.gd` — parses one script (syntax, typing, and Godot 4.8's error-level `inference_on_variant` diagnostic) without running it. Check each modified `.gd` this way.
   - `godot --headless --path <project_dir> --quit-after 2` — boots the main scene for a couple of frames and surfaces scene-load/parse/runtime errors from the boot path.
5. If Godot is already open, note that it reloads changed `.gd` scripts automatically, and ask the user to press `F5` (Run Project) or reload the scene if `.tscn` changed.
