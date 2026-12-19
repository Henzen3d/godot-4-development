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
2. **Keep `load_steps` consistent**: when adding or removing `[ext_resource]` or `[sub_resource]` blocks, update `load_steps=<count>` in `[gd_scene load_steps=... format=3]` (count = number of `ext_resource` + `sub_resource` entries + 1).
3. **Never invent `uid://` strings**: if creating a brand-new `.tscn` or referencing a newly created script/resource without a UID yet, omit `uid="..."` and let Godot generate and save it on the next editor open/reimport.
4. **Match resource IDs exactly**: every `ExtResource("id")` and `SubResource("id")` referenced by a node must match an existing `[ext_resource ... id="id"]` or `[sub_resource ... id="id"]` header.
5. **Preserve parent paths**:
   - The root node has **no** `parent=` attribute.
   - Direct children of the root use `parent="."`.
   - Nested children use relative paths such as `parent="Sprite2D"` or `parent="UI/HUD"`.
6. **Avoid hand-authoring complex binary-backed meshes, skeletons, or `TileMapLayer` data**: create those in the Godot editor (or via MCP) and attach/edit their `.gd` scripts in text.

---

## 3. Handling `.uid` Sidecar Files (Godot 4.4+)

Starting in Godot 4.4, Godot creates `.uid` files alongside scripts (`.gd.uid`), shaders (`.gdshader.uid`), and other text resources to track stable references even when files are moved or renamed.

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
4. If the Godot executable is available on PATH, run a quick headless parse check (e.g., `godot --headless --quit --path <project_dir>`).
5. If Godot is already open, note that it reloads changed `.gd` scripts automatically, and ask the user to press `F5` (Run Project) or reload the scene if `.tscn` changed.
