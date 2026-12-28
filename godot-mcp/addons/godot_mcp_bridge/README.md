# Godot MCP Bridge Addon

Pure GDScript 2.0 EditorPlugin (`127.0.0.1:6550`) and Runtime Bridge (`127.0.0.1:9090`) for the bundled MCP server in [`godot-4-development`](https://github.com/Henzen3d/godot-4-development).

- **Compatibility:** EditorPlugin targets Godot 4.x GDScript (tested on 4.8); `runtime_bridge.gd` requires **Godot 4.5+** for `OS.add_logger()` error capture.
- **Security:** loopback only, debug-build-only runtime bridge, rejects non-JSON/HTTP lines, optional `GODOT_MCP_TOKEN`, 1 MB buffer cap, 8-client cap, `.png`-only `user://`/`res://` screenshot paths.
- **Uninstall before shipping:** remove `addons/godot_mcp_bridge/` (or call `bridge_uninstall` via MCP) before exporting release builds.
- **License:** MIT (developed with AI coding agent assistance and verified against Godot 4.8-stable).
