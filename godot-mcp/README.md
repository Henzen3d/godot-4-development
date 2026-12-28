# `@henzen3d/godot-mcp` (Zero-Dependency Node.js + GDScript EditorPlugin & Runtime Bridge)

> **[English (Default)](README.md) · [Português (BR)](README.pt-BR.md)** · Registry manifest: [`server.json`](server.json) (`io.github.Henzen3d/godot-mcp`)

A lightweight, **zero-dependency** Model Context Protocol (**MCP**) server (Node.js 20+ + pure GDScript 2.0 addon) for AI-assisted **Godot 4.x** game development — **no `npm install` and no `.NET` SDK required**.

- **Headless / File Layer:** edits `project.godot`, `InputMap`, autoloads, `.tscn` (no deprecated `load_steps`), `.tres`, validates GDScript, runs diagnostics/tests (GUT/gdUnit4/script), and exports builds.
- **EditorPlugin (`127.0.0.1:6550`) + Runtime Bridge (`127.0.0.1:9090`):** pure GDScript 2.0 addon with **Undo/Redo** in the open editor, live `SceneTree` inspection, `OS.add_logger()` error capture (**Godot 4.5+**), `InputEventAction` injection, screenshots, and single-expression `eval`. Tested on **Godot 4.8-stable**.
- **Compact Mode (`GODOT_MCP_TOOL_MODE=compact`):** advertises only 2 tools (`godot_catalog` + `godot_call`) to save context tokens.

---

## Quick Setup

### Claude Code CLI
```bash
claude mcp add godot -e GODOT_PATH="/absolute/path/to/godot" -e GODOT_MCP_TOOL_MODE=compact -- node "/absolute/path/to/godot-4-development/godot-mcp/src/server.mjs"
```

### Generic JSON (`mcpServers` — Cursor, Antigravity, Claude Desktop, etc.)
See copy-paste templates in [`examples/`](examples/) (`mcp-config.full.json`, `mcp-config.compact.json`, `mcp-config.windows.json`):

```json
{
  "mcpServers": {
    "godot": {
      "command": "node",
      "args": ["/absolute/path/to/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "/absolute/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

> **Windows:** point `GODOT_PATH` to `Godot_v4.8-stable_win64_console.exe` (console wrapper prints headless stdout/stderr) and escape backslashes (`\\`) inside JSON.

### Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.godot]
command = "node"
args = ["/absolute/path/to/godot-4-development/godot-mcp/src/server.mjs"]
env = { GODOT_PATH = "/absolute/path/to/godot", GODOT_MCP_TOOL_MODE = "compact" }
```

### VS Code (`.vscode/mcp.json`)
```json
{
  "servers": {
    "godot": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "/absolute/path/to/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

---

## Installing the Bridge Addon in a Godot Project

Call `bridge_install` with your game's `projectPath`, or copy `addons/godot_mcp_bridge/` into your project manually:

- **Editor Plugin (`127.0.0.1:6550`):** enabled in `Project > Project Settings > Plugins > Godot MCP Bridge` (preserves any other enabled plugins such as GUT or gdUnit4).
- **Runtime Bridge (`127.0.0.1:9090`):** registered as autoload `McpRuntimeBridge` (requires Godot 4.5+ for `Logger`; automatically disabled in release exports via `OS.is_debug_build()`).

Before shipping your game, call **`bridge_uninstall`** to remove the addon and unregister its autoload.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `GODOT_PATH` | auto-detected | Absolute path to the Godot executable (console `.exe` on Windows) |
| `GODOT_MCP_TOOL_MODE` | `full` | `full` (all 65 tools) or `compact` (`godot_catalog` + `godot_call`) |
| `GODOT_MCP_ALLOWED_DIRS` | unrestricted | Allowed project roots (`;` or `,` on Windows; `:` or `,` on Linux/macOS) |
| `GODOT_MCP_TOKEN` | auto (shared file) | Shared secret required on every bridge JSON-RPC request; if unset, both Node and Godot automatically read/create a random 128-bit token file (`%APPDATA%\godot-mcp\token` on Windows, `~/.config/godot-mcp/token` on macOS/Linux) |
| `GODOT_MCP_TOKEN_FILE` | OS default above | Optional custom path for the automatic shared bridge token file |
| `GODOT_MCP_ALLOW_EMPTY_TOKEN` | `0` | Set to `1` only on trusted single-user machines to allow unauthenticated loopback connections |
| `GODOT_MCP_EDITOR_PORT` | `6550` | Loopback port for the EditorPlugin |
| `GODOT_MCP_RUNTIME_PORT` | `9090` | Loopback port for the Runtime Bridge |
| `GODOT_MCP_BRIDGE_TIMEOUT_MS` | `10000` | Timeout (ms) for loopback bridge RPC calls |
| `GODOT_MCP_CLI_TIMEOUT_MS` | `60000` | Timeout (ms) for headless Godot CLI invocations |
| `GODOT_MCP_DEBUG` | `false` | Log debug info to `stderr` (also honors `DEBUG=true`) |

---

## Tool Catalog (65 Operations)

- **Project, Autoload, Layout & InputMap (13):** `godot_detect_info`, `project_list_files`, `project_search`, `project_read_file`, `project_write_file`, `project_edit_file`, `project_get_settings`, `project_set_setting`, `input_map_list`, `input_map_set_action`, `autoload_manage`, `project_create_folder_layout`, `project_rename_file` (preserves `.uid` sidecar + updates refs)
- **Scenes, Signals & Resources (7):** `scene_inspect`, `scene_create`, `scene_add_node`, `scene_remove_node`, `scene_set_node_property`, `signal_connect_in_scene`, `resource_create`
- **Scripts, LSP, Diagnostics, Tests & Export (11):** `script_validate`, `gdscript_scaffold`, `gdscript_rename_symbol`, `gdscript_lsp`, `lookup_godot_api` (live `ClassDB` or headless), `project_import_assets`, `project_diagnostics`, `project_run_tests`, `capture_movie`, `godot_run_headless_script`, `project_export`
- **Godot 4.x Subsystems (6):** `physics_set_layer_names`, `audio_create_bus_layout`, `audio_list_buses`, `shader_create`, `ui_create_theme` (4.8 theme sounds), `animation_inspect`
- **Bridge & Execution (5):** `bridge_status`, `bridge_install`, `bridge_uninstall`, `project_run` (supports `headless` + `userArgs` after `--`), `project_stop`
- **Live Editor — TCP 6550 w/ Undo/Redo (13):** `editor_get_state`, `editor_get_scene_tree`, `editor_open_scene`, `editor_save_scene`, `editor_add_node`, `editor_remove_node`, `editor_set_property`, `editor_attach_script`, `editor_select_nodes`, `editor_play`, `editor_screenshot_viewport`, `editor_filesystem_scan`, `editor_eval`
- **Live Runtime — TCP 9090 (10):** `game_get_state`, `game_get_scene_tree`, `game_get_node`, `game_set_node_property`, `game_call_method`, `game_inject_input`, `game_screenshot`, `game_eval`, `game_get_logs`, `game_control`

---

## Tests

```bash
npm --prefix godot-mcp test
```

## Security

- Both TCP servers listen **strictly on `127.0.0.1`**, immediately disconnect non-JSON/HTTP lines (blocking cross-origin browser `POST` requests), cap line buffers at **1 MB** and concurrent clients at **8**.
- `runtime_bridge.gd` skips startup completely in exported release builds (`OS.is_debug_build()`).
- Fail-closed shared auth token: auto-managed via a user-local token file (no manual env setup required), with optional `GODOT_MCP_TOKEN` override and constant-time comparison.
- File operations block path traversal outside `res://` and honor `GODOT_MCP_ALLOWED_DIRS`; screenshot paths only allow `.png` files under `user://` or `res://` with no `..` segments.
- File writes are atomic (temp file + rename). See [`../SECURITY.md`](../SECURITY.md) for reporting details.

## License

[MIT](../LICENSE) · Back to [`godot-4-development`](../README.md)
