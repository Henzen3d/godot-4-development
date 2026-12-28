extends Node

## Runtime bridge autoload listening on 127.0.0.1:9090 (loopback only).
## Allows AI agents to inspect the live SceneTree, read/mutate nodes,
## inject InputMap actions, capture screenshots, and evaluate expressions.

const JsonRpc := preload("res://addons/godot_mcp_bridge/json_rpc_peer.gd")

const DEFAULT_PORT: int = 9090
const MAX_LOGS: int = 500


class _BridgeLogger extends Logger:
	var _mutex: Mutex = Mutex.new()
	var _entries: Array[String] = []
	var _max_entries: int
	var _total_logged: int = 0
	var _dropped: int = 0

	func _init(max_entries: int = MAX_LOGS) -> void:
		_max_entries = max(1, max_entries)

	func append_entry(level: String, message: String) -> void:
		var cleaned: String = message.strip_edges(false, true)
		if cleaned.is_empty():
			return
		var line: String = "[%d] [%s] %s" % [Time.get_ticks_msec(), level, cleaned]
		_mutex.lock()
		_entries.append(line)
		_total_logged += 1
		if _entries.size() > _max_entries:
			_entries.pop_front()
			_dropped += 1
		_mutex.unlock()

	func _log_error(
		function: String,
		file: String,
		line: int,
		code: String,
		rationale: String,
		_editor_notify: bool,
		error_type: int,
		_script_backtraces: Array[ScriptBacktrace]
	) -> void:
		var level: String = "ERROR"
		match error_type:
			Logger.ERROR_TYPE_WARNING:
				level = "WARN"
			Logger.ERROR_TYPE_SCRIPT:
				level = "SCRIPT_ERROR"
			Logger.ERROR_TYPE_SHADER:
				level = "SHADER_ERROR"
		var detail: String = rationale if not rationale.is_empty() else code
		var loc: String = "%s:%d" % [file, line] if not file.is_empty() else function
		append_entry(level, "%s (%s in %s)" % [detail, loc, function])

	func _log_message(message: String, error: bool) -> void:
		append_entry("ERR" if error else "INFO", message)

	func get_logs(cursor: int, limit: int) -> Dictionary:
		var safe_limit: int = clamp(limit, 1, _max_entries)
		_mutex.lock()
		var first_available: int = _dropped
		var requested: int = max(0, cursor)
		var missed: int = max(0, first_available - requested)
		var effective_cursor: int = max(requested, first_available)
		var start_idx: int = clamp(effective_cursor - first_available, 0, _entries.size())
		var end_idx: int = min(_entries.size(), start_idx + safe_limit)
		var slice: Array[String] = _entries.slice(start_idx, end_idx)
		var result: Dictionary = {
			"lines": slice,
			"cursor": effective_cursor,
			"nextCursor": first_available + end_idx,
			"total": _total_logged,
			"dropped": _dropped,
			"missed": missed,
		}
		_mutex.unlock()
		return result


var _tcp_server: TCPServer = TCPServer.new()
var _clients: Array[Dictionary] = []
var _port: int = DEFAULT_PORT
var _logger: _BridgeLogger = null
var _auth_token: String = ""


func _ready() -> void:
	# Never open the remote eval port in exported release builds.
	if not OS.is_debug_build():
		return
	process_mode = Node.PROCESS_MODE_ALWAYS
	_logger = _BridgeLogger.new(MAX_LOGS)
	OS.add_logger(_logger)
	var auth: Dictionary = JsonRpc.resolve_auth_token()
	_auth_token = str(auth.get("token", ""))
	match str(auth.get("source", "")):
		"allow_empty":
			push_warning("[McpRuntimeBridge] GODOT_MCP_ALLOW_EMPTY_TOKEN=1 — accepting unauthenticated loopback clients.")
		"file":
			print("[McpRuntimeBridge] Loaded shared auth token from %s" % str(auth.get("path", "")))
		"file_created":
			print("[McpRuntimeBridge] Created shared auth token at %s" % str(auth.get("path", "")))
		"ephemeral":
			print("[McpRuntimeBridge] GODOT_MCP_TOKEN unset — generated session token: %s" % _auth_token)

	var env_port: String = OS.get_environment("GODOT_MCP_RUNTIME_PORT")
	if env_port.is_valid_int():
		_port = int(env_port)

	var err: Error = _tcp_server.listen(_port, "127.0.0.1")
	if err != OK:
		push_warning("[McpRuntimeBridge] Failed to listen on 127.0.0.1:%d (error %d)" % [_port, err])
		return
	record_log("McpRuntimeBridge listening on 127.0.0.1:%d" % _port)


func record_log(message: String, level: String = "INFO") -> void:
	if _logger != null:
		_logger.append_entry(level, message)


func get_buffered_logs(cursor: int = 0, limit: int = 200) -> Dictionary:
	if _logger == null:
		return {"lines": [], "cursor": 0, "nextCursor": 0, "total": 0, "dropped": 0, "missed": 0}
	return _logger.get_logs(cursor, limit)


func _exit_tree() -> void:
	for client: Dictionary in _clients:
		var peer: StreamPeerTCP = client["peer"]
		peer.disconnect_from_host()
	_clients.clear()
	if _tcp_server.is_listening():
		_tcp_server.stop()
	if _logger != null:
		OS.remove_logger(_logger)
		_logger = null


func _process(_delta: float) -> void:
	if not _tcp_server.is_listening():
		return

	while _tcp_server.is_connection_available():
		var peer: StreamPeerTCP = _tcp_server.take_connection()
		if peer != null:
			if _clients.size() >= JsonRpc.MAX_CLIENTS:
				peer.disconnect_from_host()
				continue
			_clients.append({"peer": peer, "buffer": PackedByteArray()})

	var alive: Array[Dictionary] = []
	for client: Dictionary in _clients:
		var peer: StreamPeerTCP = client["peer"]
		peer.poll()
		var status: StreamPeerTCP.Status = peer.get_status()
		if status == StreamPeerTCP.STATUS_ERROR or status == StreamPeerTCP.STATUS_NONE:
			continue

		var disconnect_client: bool = false
		var available: int = peer.get_available_bytes()
		if available > 0:
			var buf: PackedByteArray = client["buffer"]
			if buf.size() + available > JsonRpc.MAX_BUFFER_BYTES:
				peer.disconnect_from_host()
				continue
			var res: Array = peer.get_data(available)
			if int(res[0]) != OK:
				peer.disconnect_from_host()
				continue
			var chunk: PackedByteArray = res[1]
			buf.append_array(chunk)
			var parsed_lines: Dictionary = JsonRpc.split_complete_lines(buf)
			var lines: Array[String] = parsed_lines["lines"]
			client["buffer"] = parsed_lines["rest"]
			for line: String in lines:
				if line.is_empty():
					continue
				# NDJSON only: immediately drop HTTP or non-JSON traffic (e.g., browser cross-origin POST).
				if not line.begins_with("{"):
					peer.disconnect_from_host()
					disconnect_client = true
					break
				_handle_line(peer, line)

		if not disconnect_client:
			alive.append(client)

	_clients = alive


func _handle_line(peer: StreamPeerTCP, line: String) -> void:
	var parser: JSON = JSON.new()
	if parser.parse(line) != OK or not (parser.data is Dictionary):
		JsonRpc.send_error(peer, null, -32700, "Invalid JSON request")
		return

	var req: Dictionary = parser.data
	var req_id: Variant = req.get("id", null)
	if not JsonRpc.tokens_match(_auth_token, str(req.get("token", ""))):
		JsonRpc.send_error(peer, req_id, -32000, "Unauthorized: invalid or missing GODOT_MCP_TOKEN.")
		return
	var method: String = str(req.get("method", ""))
	var params: Dictionary = req.get("params", {}) if req.get("params", null) is Dictionary else {}

	match method:
		"ping":
			JsonRpc.send_result(peer, req_id, {
				"role": "runtime",
				"godotVersion": Engine.get_version_info().get("string", "unknown"),
			})
		"game_get_state":
			var cur: Node = get_tree().current_scene
			JsonRpc.send_result(peer, req_id, {
				"currentScene": cur.scene_file_path if cur != null else "",
				"currentSceneRoot": String(cur.name) if cur != null else "",
				"fps": Engine.get_frames_per_second(),
				"nodeCount": get_tree().get_node_count(),
				"paused": get_tree().paused,
				"timeScale": Engine.time_scale,
				"ticksMsec": Time.get_ticks_msec(),
			})
		"game_get_scene_tree":
			var root_path: String = str(params.get("rootPath", "/root"))
			var max_depth: int = clampi(int(params.get("maxDepth", 10)), 1, JsonRpc.MAX_TREE_DEPTH)
			var start_node: Node = get_node_or_null(NodePath(root_path))
			if start_node == null:
				JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % root_path)
				return
			JsonRpc.send_result(peer, req_id, {
				"tree": JsonRpc.serialize_node_tree(start_node, max_depth),
			})
		"game_get_node":
			_cmd_get_node(peer, req_id, params)
		"game_set_node_property":
			_cmd_set_property(peer, req_id, params)
		"game_call_method":
			_cmd_call_method(peer, req_id, params)
		"game_inject_input":
			_cmd_inject_input(peer, req_id, params)
		"game_screenshot":
			_cmd_screenshot(peer, req_id, params)
		"game_eval":
			_cmd_eval(peer, req_id, params)
		"game_get_logs":
			var cursor: int = max(0, int(params.get("cursor", 0)))
			var limit: int = clamp(int(params.get("limit", 200)), 1, MAX_LOGS)
			JsonRpc.send_result(peer, req_id, get_buffered_logs(cursor, limit))
		"game_control":
			_cmd_control(peer, req_id, params)
		_:
			JsonRpc.send_error(peer, req_id, -32601, "Unknown runtime method: %s" % method)


func _cmd_get_node(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var node_path: String = str(params.get("nodePath", ""))
	var node: Node = get_node_or_null(NodePath(node_path))
	if node == null:
		JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % node_path)
		return
	var props: Array = params.get("properties", []) if params.get("properties", null) is Array else []
	var data: Dictionary = {
		"name": String(node.name),
		"type": node.get_class(),
		"path": String(node.get_path()),
	}
	if props.is_empty():
		for common: String in ["position", "global_position", "rotation", "scale", "velocity", "visible", "text"]:
			if common in node:
				data[common] = node.get(StringName(common))
	else:
		for p: Variant in props:
			var p_name: String = str(p)
			data[p_name] = node.get(StringName(p_name))
	JsonRpc.send_result(peer, req_id, data)


func _cmd_set_property(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var node_path: String = str(params.get("nodePath", ""))
	var prop: String = str(params.get("property", ""))
	var node: Node = get_node_or_null(NodePath(node_path))
	if node == null:
		JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % node_path)
		return
	node.set(StringName(prop), JsonRpc.decode_variant(params.get("value", null)))
	JsonRpc.send_result(peer, req_id, {"updated": true, "nodePath": node_path, "property": prop})


func _cmd_call_method(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var node_path: String = str(params.get("nodePath", ""))
	var method_name: String = str(params.get("method", ""))
	var raw_args: Array = params.get("args", []) if params.get("args", null) is Array else []
	var node: Node = get_node_or_null(NodePath(node_path))
	if node == null:
		JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % node_path)
		return
	if not node.has_method(StringName(method_name)):
		JsonRpc.send_error(peer, req_id, -32601, "Node has no method: %s" % method_name)
		return
	var decoded_args: Array = []
	for a: Variant in raw_args:
		decoded_args.append(JsonRpc.decode_variant(a))
	var ret: Variant = node.callv(StringName(method_name), decoded_args)
	JsonRpc.send_result(peer, req_id, {"result": ret})


func _dispatch_action_event(action: StringName, pressed: bool, strength: float = 1.0) -> void:
	var ev: InputEventAction = InputEventAction.new()
	ev.action = action
	ev.pressed = pressed
	ev.strength = strength if pressed else 0.0
	Input.parse_input_event(ev)


func _cmd_inject_input(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var kind: String = str(params.get("kind", ""))
	match kind:
		"action_press":
			var action_str: String = str(params.get("action", ""))
			if action_str.is_empty():
				JsonRpc.send_error(peer, req_id, -32602, "Missing required 'action' parameter.")
				return
			var action: StringName = StringName(action_str)
			if not InputMap.has_action(action):
				JsonRpc.send_error(peer, req_id, -32602, "Unknown InputMap action: %s" % action_str)
				return
			_dispatch_action_event(action, true, float(params.get("strength", 1.0)))
		"action_release":
			var action_str: String = str(params.get("action", ""))
			if action_str.is_empty():
				JsonRpc.send_error(peer, req_id, -32602, "Missing required 'action' parameter.")
				return
			var action: StringName = StringName(action_str)
			if not InputMap.has_action(action):
				JsonRpc.send_error(peer, req_id, -32602, "Unknown InputMap action: %s" % action_str)
				return
			_dispatch_action_event(action, false, 0.0)
		"action_tap":
			var action_str: String = str(params.get("action", ""))
			if action_str.is_empty():
				JsonRpc.send_error(peer, req_id, -32602, "Missing required 'action' parameter.")
				return
			var action: StringName = StringName(action_str)
			if not InputMap.has_action(action):
				JsonRpc.send_error(peer, req_id, -32602, "Unknown InputMap action: %s" % action_str)
				return
			var duration_ms: int = max(16, int(params.get("durationMs", 100)))
			_dispatch_action_event(action, true, float(params.get("strength", 1.0)))
			# process_always=true, process_in_physics=false, ignore_time_scale=true
			# so hitstop (Engine.time_scale == 0) or pause never leaves an action stuck.
			get_tree().create_timer(float(duration_ms) / 1000.0, true, false, true).timeout.connect(
				func() -> void: _dispatch_action_event(action, false, 0.0)
			)
		"key_press", "key_release":
			var ev: InputEventKey = InputEventKey.new()
			ev.keycode = int(params.get("keycode", 0)) as Key
			ev.pressed = (kind == "key_press")
			Input.parse_input_event(ev)
		"mouse_click":
			var btn: InputEventMouseButton = InputEventMouseButton.new()
			btn.button_index = int(params.get("button", 1)) as MouseButton
			btn.position = Vector2(float(params.get("x", 0.0)), float(params.get("y", 0.0)))
			btn.pressed = true
			Input.parse_input_event(btn)
			var up: InputEventMouseButton = btn.duplicate() as InputEventMouseButton
			up.pressed = false
			Input.parse_input_event(up)
		_:
			JsonRpc.send_error(peer, req_id, -32602, "Unknown input kind: %s" % kind)
			return
	JsonRpc.send_result(peer, req_id, {"injected": true, "kind": kind})


func _cmd_screenshot(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var raw_path: String = str(params.get("outputPath", "user://mcp_game_screenshot.png"))
	var output_path: String = JsonRpc.sanitize_output_path(raw_path)
	if output_path.is_empty():
		JsonRpc.send_error(peer, req_id, -32602, "Invalid outputPath: must be a .png path under user:// or res:// with no '..' segments.")
		return
	var img: Image = get_viewport().get_texture().get_image()
	if img == null or img.is_empty():
		JsonRpc.send_error(peer, req_id, -32003, "Failed to capture viewport image.")
		return
	var global_path: String = ProjectSettings.globalize_path(output_path)
	var err: Error = img.save_png(global_path)
	JsonRpc.send_result(peer, req_id, {
		"saved": err == OK,
		"path": global_path,
		"width": img.get_width(),
		"height": img.get_height(),
	})


func _cmd_eval(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var expr_text: String = str(params.get("expression", ""))
	var expr: Expression = Expression.new()
	var parse_err: Error = expr.parse(expr_text)
	if parse_err != OK:
		JsonRpc.send_error(peer, req_id, -32602, "Expression parse error: %s" % expr.get_error_text())
		return
	var base: Node = get_tree().current_scene if get_tree().current_scene != null else get_tree().root
	var result: Variant = expr.execute([], base, true)
	if expr.has_execute_failed():
		JsonRpc.send_error(peer, req_id, -32004, "Expression execute error: %s" % expr.get_error_text())
		return
	JsonRpc.send_result(peer, req_id, {"value": result})


func _cmd_control(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var cmd: String = str(params.get("command", ""))
	match cmd:
		"pause":
			get_tree().paused = true
		"unpause":
			get_tree().paused = false
		"change_scene":
			var scene_path: String = str(params.get("scenePath", ""))
			var err: Error = get_tree().change_scene_to_file(scene_path)
			if err != OK:
				JsonRpc.send_error(peer, req_id, -32005, "Failed to change scene: %s (err %d)" % [scene_path, err])
				return
		"quit":
			JsonRpc.send_result(peer, req_id, {"quitting": true})
			get_tree().quit()
			return
		_:
			JsonRpc.send_error(peer, req_id, -32602, "Unknown control command: %s" % cmd)
			return
	JsonRpc.send_result(peer, req_id, {"ok": true, "command": cmd})
