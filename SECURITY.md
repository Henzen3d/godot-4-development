# Security Policy

## Supported Versions

Only the latest release on `main` (`v2.11.x`) receives security fixes.

## Threat Model & Built-in Mitigations

The bundled `godot-mcp/` server and `addons/godot_mcp_bridge/` plugin expose local developer automation:
- **Loopback only:** both TCP servers bind strictly to `127.0.0.1` (`6550` editor, `9090` runtime).
- **Debug builds only:** `runtime_bridge.gd` returns immediately in exported release builds (`if not OS.is_debug_build(): return`).
- **HTTP/cross-origin rejection:** both servers immediately disconnect any client sending lines that do not start with `{` (blocks browser `POST` / cross-origin requests).
- **Resource & client caps:** max 8 concurrent loopback clients and 1 MB line buffer.
- **Fail-closed session token:** if `GODOT_MCP_TOKEN` is unset, both bridges generate a random 128-bit session token (printed to stdout) and reject unauthenticated requests using constant-time comparison in `McpJsonRpcPeer`. Set `GODOT_MCP_TOKEN` in both Godot and MCP client environments for automated connections (or explicitly opt into `GODOT_MCP_ALLOW_EMPTY_TOKEN=1` on trusted single-user machines).
- **Path safety:** MCP file tools block path traversal outside `res://` and enforce `GODOT_MCP_ALLOWED_DIRS`; screenshot commands allow only `.png` paths under `user://` or `res://` with no `..` segments.
- **Arbitrary execution caveat:** `game_eval` and `editor_eval` execute GDScript inside the local Godot process by design. Do not run untrusted projects with the bridge enabled, and always remove the addon (`bridge_uninstall`) before shipping.

## Reporting a Vulnerability

Please **do not** open public issues for security vulnerabilities. Use GitHub private vulnerability reporting:

https://github.com/Henzen3d/godot-4-development/security/advisories/new

Include reproduction steps, affected Godot/Node.js versions, and whether the issue involves the loopback bridges (`6550`/`9090`), `GODOT_MCP_ALLOWED_DIRS` / path validation, or the addon.
