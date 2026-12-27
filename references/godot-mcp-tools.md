# Godot MCP — Operational Manual

## Purpose

This document guides AI agents in operating **Model Context Protocol (MCP)** servers connected to Godot Engine 4.x. It establishes protocols for interacting with headless tooling, editor control, runtime bridges, and evidence-based playtesting.

---

## Reference Sources & MCP Ecosystems

There are three primary setups in the Godot 4 ecosystem. MCP servers evolve quickly, so treat the counts and details below as a snapshot and verify against the active session.

### 0. Bundled `godot-mcp/` (Zero-dependency Node.js 20+ + pure GDScript 2.0 addon for Godot 4.8)

- **65 operations** covering project/`InputMap`/autoload management, UID-preserving file rename, symbol rename, `gdscript_lsp`, `lookup_godot_api` (`ClassDB`), `capture_movie`, `.tscn`/`.tres`/signal editing (no deprecated `load_steps`), physics/audio/shader/UI theme (4.8 sounds)/animation helpers, headless validation/diagnostics/tests/export, an undoable **EditorPlugin** (`127.0.0.1:6550`), and a live **Runtime Bridge** (`127.0.0.1:9090`).
- **Launch & install:** call `bridge_install` (preserves existing entries in `[editor_plugins] enabled`) to install `addons/godot_mcp_bridge/`, then launch with **`project_run`** (accepts `scenePath`, `headless`, and `userArgs` appended after `--` for `OS.get_cmdline_user_args()`).
- **Runtime guarantees (v2.5+):**
  - `game_get_logs` captures `push_error`, `push_warning`, script/shader errors, and stdout/stderr via a `Mutex`-guarded `Logger` (`OS.add_logger()`, Godot 4.5+), with monotonic `cursor`/`nextCursor`, `dropped`, and `missed` fields.
  - `game_inject_input` dispatches `InputEventAction` via `Input.parse_input_event()` so both `_input()`/`_unhandled_input()` handlers and polling (`Input.is_action_pressed()`) fire; `action_tap` uses `ignore_time_scale = true` so hitstop never leaves an action stuck. Note: `mouse_click` uses **window** coordinates (convert stretched viewport positions via `get_tree().root.get_final_transform() * viewport_pos`), sends press+release with **no `mouse_motion`/drag**, and does **not** update `get_global_mouse_position()` — always read `event.position`, and expose `OS.is_debug_build()` hooks for drag/box-select and 3D camera aiming (`debug_look_at` / `debug_aim_at`).
  - `game_eval` evaluates a **single GDScript `Expression`** against `current_scene` (no `return`, `var`, or multi-statement blocks). Note: `McpRuntimeBridge`'s `Logger` subclass requires **Godot 4.5+** (even when a game blueprint itself targets `engine_min: "4.3"`).
- **Compact mode:** `GODOT_MCP_TOOL_MODE=compact` exposes `godot_catalog` + `godot_call`.

### A. `tugcantopaloglu/godot-mcp` (Node.js; fork of `Coding-Solo/godot-mcp`; requires Godot 4.4+)

- **170 tools** covering project management, headless scene operations, nodes, scripts, resources, project settings/search, UI, audio, physics, input injection, networking, and runtime bridging. Supports GDScript and C#/.NET projects.
- **Validation & diagnostics:** `validate_script` / `validate_scripts` (headless syntax/type checks, resolving autoloads), `get_project_diagnostics` (import errors, GDScript diagnostics, retained runtime errors), `lookup_godot_api`.
- **Code intelligence:** `gdscript_lsp` (Godot language server: definitions, references, hover docs, script outline) and `gdscript_rename` (project-wide rename with preview until `apply`).
- **Testing & capture:** `run_project_tests` (runs an installed GUT or gdUnit4 suite headlessly and reports counts/failures), `capture_movie` (Movie Maker at fixed FPS to PNG frames + WAV or MJPEG AVI for deterministic playtests), `manage_ci_pipeline`.
- **Editor bridge:** optional plugin installed by `editor_bridge` enables `editor_get_state` / `editor_edit` to inspect and edit the scene open in the Godot editor; each call is one undo step.
- **Compact tool mode:** `GODOT_MCP_TOOL_MODE=compact` advertises only two tools — `godot_catalog` (find operations; `ops` prints parameters, `query` searches names/descriptions/domains) and `godot_call` (`{ "op": "create_scene", "params": { ... } }`) — using ~170 tokens instead of ~25k for the full list. All operations remain available.
- **Environment variables:** `GODOT_PATH` (Godot executable), `GODOT_MCP_TOOL_MODE` (`full` default, or `compact`), `GODOT_MCP_ALLOWED_DIRS` (restrict project roots, `;`/`,` separated on Windows, `:`/`,` elsewhere; symlinks resolved first), `DEBUG=true` (server-side logging).
- **Installation:** `npx --yes @tugcantopaloglu/godot-mcp@latest` (pin a version such as `@3.5.0` for reproducible setups). On Windows, if the client cannot spawn `npx`, use `cmd.exe` as the command with `["/d", "/c", "npx", "--yes", "@tugcantopaloglu/godot-mcp@latest"]`.
- **Runtime bridge:** `run_project` auto-installs the bridge temporarily and uses a per-run loopback port (so multiple projects can run concurrently). TCP `127.0.0.1:9090` is used only when the bridge is registered manually as the `McpInteractionServer` autoload.

### B. `IvanMurzak/Godot-MCP` (Godot Asset Library #5245; Apache-2.0; C# addon + `godot-cli`; tested on Godot 4.3–4.8)

- **RQL-based toolset** (not one tool per operation): `rql-query`, `rql-mutate`, `rql-schema` cover scenes, nodes, resources, project settings, and API lookup; `script-create`, `script-update`, `script-attach-to-node`, `script-validate`, `script-read`, `script-delete`, `script-build`, `csharp-exec` cover scripts; `screenshot-viewport` / `screenshot-camera` / `screenshot-isolated` capture visuals; `game-run` launches the game; opt-in runtime tools (`console-*`, `reflection-*`, `runtime-errors-*`).
- **Requirements:** the **.NET** build of the Godot 4.3+ editor and the .NET SDK (10 recommended, 8 minimum). The project needs a C# solution (`Project > Tools > C# > Create C# Solution`) even when all game code stays in GDScript. Install with `npm i -g godot-cli` (Node 22.14+) then `godot-cli install-plugin <project>`, or from AssetLib (which then requires the addon's NuGet references).
- **Architecture:** the addon opens no port and connects *out* to an MCP server — hosted **ai-game.dev** cloud (default, no open ports, key per project) or a local **GameDev-MCP-Server** (loopback only, optional bearer token). Agents connect to that same server; `godot-cli setup-mcp <agent> <project>` writes the client config (Claude Code, Cursor, VS Code/Copilot, Codex, Gemini CLI, Antigravity, OpenCode, etc.).
- **Outdated lore:** older guides describe this server as "42 tools in 12 families" or tell you to "connect to the exposed local MCP port" — both are obsolete.

> [!IMPORTANT]
> The active session's tool schema is the **single source of truth**. Never invoke tool names from memory without inspecting the schemas provided in the session. In compact mode, first call `godot_catalog` to discover the operation name and parameters, then `godot_call`.

---

## 1. Dynamic Tool Discovery Workflow

```mermaid
flowchart TD
    A[Identify Intent] --> B[Query Active MCP Tool Schema]
    B --> C{Tool Exists?}
    C -- Yes --> D[Validate Argument Types]
    D --> E[Execute MCP Call]
    E --> F[Inspect Response / Log]
    C -- No --> G[Use Fallback Alternative: CLI / Surgical File Editing]
```

1. **Discover Available Tools:** Check exposed tool names and descriptions.
2. **Read Parameter Schemas:** Inspect expected types (e.g., paths like `res://`, vectors like `{"x": 100, "y": 200}`, or arrays of floats).
3. **Execute with Validated Arguments:** Prevent invocations with missing required fields.
4. **Handle Fallbacks Gracefully:** If a specific MCP tool is unavailable, fall back to CLI commands (`godot --headless`) or direct manipulation of `.tscn` and `.gd` files.

---

## 2. Functional Tool Categories

| Category | Typical Operations | Operation Mode |
|---|---|---|
| **Project** | Read/modify `project.godot`, list autoloads, configure `InputMap`, query version. | Headless / Static |
| **Filesystem & Search** | Create/move/read files in `res://`, text search (`search_project_text`), UID-preserving renames (`.uid`). | Static |
| **Scenes & Nodes** | Create `.tscn` scenes, add/configure/reparent/delete nodes, save changes. | Headless / Parser / Runtime |
| **Resources** | Create/edit `.tres` (materials, `SpriteFrames`, `Theme`, `AudioStreamRandomizer`). | Headless |
| **Scripts & Validation** | Create/attach `.gd`, `validate_script(s)`, `gdscript_lsp`, `gdscript_rename`, `lookup_godot_api`. | Static / Headless |
| **Diagnostics & Tests** | `get_project_diagnostics` (import, GDScript, runtime errors), `run_project_tests` (GUT / gdUnit4). | Headless |
| **Editor Bridge** | `editor_bridge`, `editor_get_state`, `editor_edit` — inspect/edit the scene open in the editor as undoable steps. | Editor plugin |
| **Runtime Control** | Launch game (`run_project`), stop, query live node tree, await runtime signals, play animation. | Runtime Bridge |
| **Input Injection** | Simulate `InputMap` actions (`press_action`, `release_action`, `set_action_vector`). | Runtime Bridge |
| **Visual / Screenshot / Movie** | Window/viewport screenshots; `capture_movie` frame dumps at fixed FPS (PNG + WAV or AVI). | Runtime |
| **Debug / Eval / Logs** | Evaluate GDScript in live SceneTree (`game_eval`), read paged logs/errors (`get_debug_output`, `game_get_logs`, `game_get_errors`). | Runtime Bridge |

---

## 3. Headless vs. Runtime Bridge Operations

### Headless Mode (Authoring / Static)
Ideal for development tasks that do not require an active game window:
- Creating and editing `.gd` scripts and `.tscn` scenes.
- Setting up physics collision layer names (`layer_names/2d_physics/*`).
- Registering actions in `InputMap`.
- Validating scripts (`validate_script(s)`, `get_project_diagnostics`) and importing assets (`import_project_assets`) before relying on `class_name` resolution in fresh checkouts.
- Running automated tests headlessly (`run_project_tests` for GUT/gdUnit4, or `godot --headless --path <project> --script res://test_suite.gd`).
- Running the game without a window: `run_project` with `headless: true`.

### Runtime Bridge Mode (Running Game Process)
Required for diagnosing physics, interactions, animations, and dynamic UI:
- Bundled `godot-mcp/`: `project_run` launches the game with `McpRuntimeBridge` listening on `127.0.0.1:9090` (installed via `bridge_install`; optional `userArgs` passed after `--`).
- External `tugcantopaloglu/godot-mcp`: `run_project` temporarily installs the interaction autoload and connects over a per-run loopback port; a manually registered `McpInteractionServer` autoload listens on TCP `127.0.0.1:9090`.
- Allows inspecting dynamically spawned nodes that do not exist in static scene files.
- Captures viewport screenshots at specific frames, or `capture_movie` for frame-exact playback.
- `game_get_logs` / `game_get_errors` / `get_debug_output` are paged (`cursor`, `limit`, default 200 lines, max 500) and keep only the newest lines — pass `nextCursor` to continue and check `dropped` (and `missed` on the bundled bridge).

> [!NOTE]
> If a runtime call fails, verify that:
> 1. The game was launched and the window is active (or run with `headless: true`);
> 2. The MCP bridge node (auto-installed autoload or manually registered `McpInteractionServer`) initialized and connected;
> 3. The local port is not blocked by a firewall or port conflict, and that no other tool is holding the project.

---

## 4. Security, File Integrity & Mitigations

- **Path Traversal Prevention:** Always use normalized relative paths prefixed with `res://` (e.g., `res://scenes/player.tscn`). Reject any path containing `../` that resolves outside the project root. For `tugcantopaloglu/godot-mcp`, set `GODOT_MCP_ALLOWED_DIRS` to restrict every project tool and export destination to approved roots.
- **Arbitrary Code Execution:** `game_eval`, `csharp-exec`, and generated scripts run with the Godot process account's permissions — treat them like running local code, keep projects under version control, and use a separate account/container for untrusted projects.
- **Atomic Modifications:** When editing textual `.tscn` or `project.godot` files, preserve unrelated existing sections. Prefer `rename_file` (with `preview: true` first) over moving files by hand, since it preserves UIDs and staged-checks affected scenes.
- **Destructive Operations:** Never wipe entire directories or replace main scenes without verifying dependencies in child scenes. For `IvanMurzak/Godot-MCP`, note that local-server authorization defaults to `none` (loopback only) — enable token auth or `GODOT_MCP_TOKEN` on shared machines, and keep cloud project keys secret.

---

## 5. Evidence-Based Playtesting (Step-by-Step)

To verify mechanics and bug fixes:

```text
1. Validate syntax of modified scripts.
2. Launch project (via MCP run_project or terminal).
3. Wait for main scene initialization.
4. Inject controlled input (e.g., hold "ui_right" for 500ms).
5. Query Player position and velocity in live SceneTree.
6. Capture screenshot to verify visual change.
7. Inspect debugger for warnings or runtime errors.
8. Terminate game process and summarize findings.
```

### Example: Character Jump Verification
- **Action:** Inject `"jump"` action.
- **Expected Evidence:** `player.velocity.y < 0` immediately after jump and `player.is_on_floor() == false`.
- **Evidence after 1 second:** `player.is_on_floor() == true` (safely landed) with no collision errors in logs.

---

## 6. Safe Runtime Evaluation (`game_eval`)

When `game_eval` (or equivalent) is enabled:
- Restrict usage to **read-only queries and diagnostics**.
- On the **bundled `godot-mcp/` bridge**, `game_eval` uses Godot's `Expression` class evaluated against `get_tree().current_scene`. Pass a **single expression with no `return` statement**:
  ```gdscript
  # Valid single-expression query (bundled godot-mcp/)
  {"player_pos": get_node("Player").global_position, "on_floor": get_node("Player").is_on_floor(), "hp": get_node("Player").health}
  ```
  Or call a dedicated debug snapshot method if the game provides one:
  ```gdscript
  get_debug_state()
  ```
- Some external servers accept multi-line script bodies with `return`; check the active tool description before calling.
- Avoid executing permanent state mutations that mask core logic bugs.
- Never leave temporary eval hooks in production code (guard optional debug helpers behind `OS.is_debug_build()` or a debug flag).
