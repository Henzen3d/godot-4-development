# Godot 4.x — Export, Web Builds & Release Checklist

Practical reference for shipping Godot 4.x games cleanly to Desktop, Web (itch.io), and Mobile without leaking debug bridges, breaking browser headers, or shipping broken saves.

---

## 1. Pre-Export Hygiene (Always Run First)

1. **Strip development / MCP addons:**
   - Remove the bundled runtime bridge before shipping (`bridge_uninstall` via MCP), **or** exclude `addons/godot_mcp_bridge/*` in `export_presets.cfg` (`exclude_filter`) and ensure `McpRuntimeBridge` is not left registered as a release autoload.
2. **Guard debug helpers:** wrap `get_debug_state()`, debug hotkeys, and cheat flags with `if OS.is_debug_build():`.
3. **Verify clean boot & saves:** run a headless `--import`, unit tests, and smoke test (`references/testing-and-ci.md`), then test a release build with a fresh `user://` directory (no prior save file).
4. **Verify asset & font inclusion:** `export_presets.cfg` includes `.tscn`, `.tres`, `.gd`, `.png`, `.ogg`, etc. automatically, but **custom non-resource files** (`.json`, `.txt`, `.csv` level packs) must be added to `include_filter` (e.g., `*.json, *.txt`).
5. **Check localization:** confirm `TranslationServer` tables and UI layouts handle longer strings (`references/ui.md` §10).

---

## 2. Headless CLI Export

Export presets live in `export_presets.cfg` (note: keep signing secrets/keystores **out** of version control via environment variables or `.export_credentials.cfg`).

```bash
# Release build (matches exact preset name in export_presets.cfg)
godot --headless --path . --export-release "Windows Desktop" build/windows/MyGame.exe
godot --headless --path . --export-release "Linux"           build/linux/MyGame.x86_64
godot --headless --path . --export-release "Web"             build/web/index.html

# Debug build (keeps debug symbols & remote debugging)
godot --headless --path . --export-debug "Windows Desktop"   build/windows-debug/MyGame.exe
```

- **Export templates:** must match the exact Godot version (e.g., `4.8.stable`). Download via Editor → *Manage Export Templates* or install into the platform templates directory for CI.
- **Bundled MCP tool:** `project_export` invokes `--export-release` / `--export-debug` directly once `export_presets.cfg` and export templates exist.

---

## 3. Web (HTML5 / WebAssembly) Pitfalls & Solutions

Web exports are the #1 place where locally working Godot games break after upload:

| Issue | Cause | Fix |
|---|---|---|
| Blank screen / `SharedArrayBuffer is not defined` | Multi-threaded Web export served without COOP/COEP headers | Either disable **Thread Support** in the Web preset (single-threaded works everywhere, simplest for itch.io!) **or** serve `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` (on itch.io: enable *"SharedArrayBuffer support"* in Embed options). |
| Silent audio on first screen | Browser autoplay policy blocks `AudioContext` before user input | Keep title music/SFX triggered after first click/keypress; Godot 4.8 improves Web sample audio resilience (`references/audio.md`). |
| Shader compile hitch on first effect | WebGL/GLES3 compiles shaders lazily | Pre-warm particles/shaders briefly during boot or use simple Compatibility renderer shaders. |
| Large download size | Uncompressed PNGs/WAVs or unused 3D assets | Use `Compatibility` renderer, `.ogg`/`.mp3` for music, VRAM/lossy compression, and strip unused files. |
| Local `file://` testing fails | Browsers block WASM fetch over `file://` | Always test locally over HTTP (e.g., `python -m http.server 8060 --directory build/web`). |

---

## 4. Platform-Specific Release Notes

- **Windows:** Decide whether to embed `.pck` into the `.exe` (`binary_format/embed_pck=true`) for a single-file itch.io build. Remember that the `console` wrapper is useful for debug, while release builds should use the non-console executable.
- **Linux:** Ensure the exported binary keeps executable permissions (`chmod +x`) when zipping from Windows!
- **macOS:** Distribution outside local testing requires Apple code signing + notarization to avoid Gatekeeper quarantine errors.
- **Android (Godot 4.8+):** Godot 4.8 ships a built-in **Android SDK Manager** in the editor. Export `.aab` for Google Play and `.apk` for sideloading; never commit release `.keystore` passwords.
- **Store Packaging:**
  - **itch.io:** push zip/folder directly with `butler push build/web user/game:html5` (verify `index.html` is at the archive root, not inside a nested subfolder!).
  - **Steam:** separate depot per OS, disable dev console/MCP bridges, test Steam Input / gamepad focus navigation from cold start.

---

## 5. Final Ship Checklist

- [ ] `addons/godot_mcp_bridge` removed or excluded; no localhost TCP port opens in release.
- [ ] `config/name`, window icon, stretch mode (`canvas_items`), and aspect ratio verified at 16:9, 16:10, and windowed resize.
- [ ] Title → Play → Pause → Game Over/Victory → Retry works end-to-end with keyboard **and** gamepad.
- [ ] Fresh save file creates cleanly; corrupt/empty save falls back to defaults without crash.
- [ ] Clean build tested **outside** the Godot editor on the target OS/browser.
- [ ] Credits & third-party asset licenses verified (no unattributed or copyrighted assets).
