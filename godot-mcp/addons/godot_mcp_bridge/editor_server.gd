@tool
extends Node

const JsonRpc := preload("res://addons/godot_mcp_bridge/json_rpc_peer.gd")

const DEFAULT_PORT: int = 6550

var _tcp_server: TCPServer = TCPServer.new()
var _clients: Array[Dictionary] = []
var _undo_redo: EditorUndoRedoManager = null
var _port: int = DEFAULT_PORT
var _auth_token: String = ""


func setup(undo_redo: EditorUndoRedoManager) -> void:
	_undo_redo = undo_redo


func _ready() -> void:
	if not Engine.is_editor_hint():
		return
	var auth: Dictionary = JsonRpc.resolve_auth_token()
	_auth_token = str(auth.get("token", ""))
	match str(auth.get("source", "")):
		"allow_empty":
			push_warning("[Godot MCP Bridge] GODOT_MCP_ALLOW_EMPTY_TOKEN=1 — accepting unauthenticated loopback clients.")
		"file":
			print("[Godot MCP Bridge] Loaded shared auth token from %s" % str(auth.get("path", "")))
		"file_created":
			print("[Godot MCP Bridge] Created shared auth token at %s" % str(auth.get("path", "")))
		"ephemeral":
			print("[Godot MCP Bridge] GODOT_MCP_TOKEN unset — generated session token: %s" % _auth_token)
	var env_port: String = OS.get_environment("GODOT_MCP_EDITOR_PORT")
	if env_port.is_valid_int():
		_port = int(env_port)

	var err: Error = _tcp_server.listen(_port, "127.0.0.1")
	if err != OK:
		push_warning("[Godot MCP Bridge] Failed to listen on 127.0.0.1:%d (error %d)" % [_port, err])
		return
	print("[Godot MCP Bridge] Editor server listening on 127.0.0.1:%d" % _port)


func stop_server() -> void:
	for client: Dictionary in _clients:
		var peer: StreamPeerTCP = client["peer"]
		peer.disconnect_from_host()
	_clients.clear()
	if _tcp_server.is_listening():
		_tcp_server.stop()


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
				"role": "editor",
				"godotVersion": Engine.get_version_info().get("string", "unknown"),
			})
		"editor_get_state":
			_cmd_get_state(peer, req_id)
		"editor_get_scene_tree":
			_cmd_get_scene_tree(peer, req_id, params)
		"editor_open_scene":
			_cmd_open_scene(peer, req_id, params)
		"editor_save_scene":
			_cmd_save_scene(peer, req_id)
		"editor_add_node":
			_cmd_add_node(peer, req_id, params)
		"editor_remove_node":
			_cmd_remove_node(peer, req_id, params)
		"editor_set_property":
			_cmd_set_property(peer, req_id, params)
		"editor_attach_script":
			_cmd_attach_script(peer, req_id, params)
		"editor_select_nodes":
			_cmd_select_nodes(peer, req_id, params)
		"editor_play":
			_cmd_play(peer, req_id, params)
		"editor_screenshot_viewport":
			_cmd_screenshot_viewport(peer, req_id, params)
		"editor_filesystem_scan":
			EditorInterface.get_resource_filesystem().scan()
			JsonRpc.send_result(peer, req_id, {"scanned": true})
		"editor_eval":
			_cmd_eval(peer, req_id, params)
		"lookup_godot_api":
			_cmd_lookup_api(peer, req_id, params)
		_:
			JsonRpc.send_error(peer, req_id, -32601, "Unknown editor method: %s" % method)


func _resolve_edited_node(node_path: String) -> Node:
	var root: Node = EditorInterface.get_edited_scene_root()
	if root == null:
		return null
	if node_path.is_empty() or node_path == ".":
		return root
	return root.get_node_or_null(NodePath(node_path))


func _cmd_get_state(peer: StreamPeerTCP, req_id: Variant) -> void:
	var root: Node = EditorInterface.get_edited_scene_root()
	var selected_paths: Array[String] = []
	for node: Node in EditorInterface.get_selection().get_selected_nodes():
		if root != null:
			selected_paths.append(String(root.get_path_to(node)))
		else:
			selected_paths.append(String(node.name))

	JsonRpc.send_result(peer, req_id, {
		"godotVersion": Engine.get_version_info().get("string", "unknown"),
		"openScenePath": root.scene_file_path if root != null else "",
		"openSceneRoot": String(root.name) if root != null else "",
		"selectedNodes": selected_paths,
		"isPlaying": EditorInterface.is_playing_scene(),
		"playingScene": EditorInterface.get_playing_scene(),
	})


func _cmd_get_scene_tree(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var root: Node = EditorInterface.get_edited_scene_root()
	if root == null:
		JsonRpc.send_error(peer, req_id, -32001, "No scene is currently open in the editor.")
		return
	var max_depth: int = clampi(int(params.get("maxDepth", 10)), 1, JsonRpc.MAX_TREE_DEPTH)
	JsonRpc.send_result(peer, req_id, {
		"scenePath": root.scene_file_path,
		"tree": JsonRpc.serialize_node_tree(root, max_depth),
	})


func _cmd_open_scene(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var scene_path: String = str(params.get("scenePath", ""))
	if scene_path.is_empty():
		JsonRpc.send_error(peer, req_id, -32602, "scenePath is required.")
		return
	EditorInterface.open_scene_from_path(scene_path)
	JsonRpc.send_result(peer, req_id, {"opened": true, "scenePath": scene_path})


func _cmd_save_scene(peer: StreamPeerTCP, req_id: Variant) -> void:
	var err: Error = EditorInterface.save_scene()
	JsonRpc.send_result(peer, req_id, {"saved": err == OK, "errorCode": err})


func _cmd_add_node(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var root: Node = EditorInterface.get_edited_scene_root()
	if root == null:
		JsonRpc.send_error(peer, req_id, -32001, "No scene open in editor.")
		return
	var parent_path: String = str(params.get("parentPath", "."))
	var type_name: String = str(params.get("type", ""))
	var node_name: String = str(params.get("name", ""))
	var props: Dictionary = params.get("properties", {}) if params.get("properties", null) is Dictionary else {}

	var parent: Node = _resolve_edited_node(parent_path)
	if parent == null:
		JsonRpc.send_error(peer, req_id, -32002, "Parent node not found: %s" % parent_path)
		return
	if not ClassDB.class_exists(type_name) or not ClassDB.can_instantiate(type_name):
		JsonRpc.send_error(peer, req_id, -32602, "Cannot instantiate class: %s" % type_name)
		return

	var new_obj: Object = ClassDB.instantiate(type_name)
	if not (new_obj is Node):
		JsonRpc.send_error(peer, req_id, -32602, "Class is not a Node: %s" % type_name)
		return
	var new_node: Node = new_obj as Node
	new_node.name = node_name
	for prop_key: Variant in props.keys():
		new_node.set(StringName(str(prop_key)), JsonRpc.decode_variant(props[prop_key]))

	if _undo_redo != null:
		_undo_redo.create_action("MCP: Add %s (%s)" % [node_name, type_name])
		_undo_redo.add_do_method(parent, "add_child", new_node, true)
		_undo_redo.add_do_property(new_node, "owner", root)
		_undo_redo.add_do_reference(new_node)
		_undo_redo.add_undo_method(parent, "remove_child", new_node)
		_undo_redo.commit_action()
	else:
		parent.add_child(new_node, true)
		new_node.owner = root

	JsonRpc.send_result(peer, req_id, {
		"added": true,
		"nodePath": String(root.get_path_to(new_node)),
		"name": String(new_node.name),
		"type": type_name,
	})


func _cmd_remove_node(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var root: Node = EditorInterface.get_edited_scene_root()
	var node_path: String = str(params.get("nodePath", ""))
	var node: Node = _resolve_edited_node(node_path)
	if node == null or node == root:
		JsonRpc.send_error(peer, req_id, -32002, "Cannot remove node: %s" % node_path)
		return
	var parent: Node = node.get_parent()
	if _undo_redo != null:
		_undo_redo.create_action("MCP: Remove %s" % node.name)
		_undo_redo.add_do_method(parent, "remove_child", node)
		_undo_redo.add_undo_method(parent, "add_child", node, true)
		_undo_redo.add_undo_property(node, "owner", root)
		_undo_redo.add_undo_reference(node)
		_undo_redo.commit_action()
	else:
		parent.remove_child(node)
		node.queue_free()

	JsonRpc.send_result(peer, req_id, {"removed": true, "nodePath": node_path})


func _cmd_set_property(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var node_path: String = str(params.get("nodePath", ""))
	var prop: String = str(params.get("property", ""))
	var node: Node = _resolve_edited_node(node_path)
	if node == null:
		JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % node_path)
		return

	var new_val: Variant = JsonRpc.decode_variant(params.get("value", null))
	var old_val: Variant = node.get(StringName(prop))

	if _undo_redo != null:
		_undo_redo.create_action("MCP: Set %s.%s" % [node.name, prop])
		_undo_redo.add_do_property(node, prop, new_val)
		_undo_redo.add_undo_property(node, prop, old_val)
		_undo_redo.commit_action()
	else:
		node.set(StringName(prop), new_val)

	JsonRpc.send_result(peer, req_id, {"updated": true, "nodePath": node_path, "property": prop})


func _cmd_attach_script(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var node_path: String = str(params.get("nodePath", ""))
	var script_path: String = str(params.get("scriptPath", ""))
	var node: Node = _resolve_edited_node(node_path)
	if node == null:
		JsonRpc.send_error(peer, req_id, -32002, "Node not found: %s" % node_path)
		return
	var res: Resource = load(script_path)
	if not (res is Script):
		JsonRpc.send_error(peer, req_id, -32602, "Script not found or invalid: %s" % script_path)
		return
	var old_script: Variant = node.get_script()
	if _undo_redo != null:
		_undo_redo.create_action("MCP: Attach script to %s" % node.name)
		_undo_redo.add_do_property(node, "script", res)
		_undo_redo.add_undo_property(node, "script", old_script)
		_undo_redo.commit_action()
	else:
		node.set_script(res)

	JsonRpc.send_result(peer, req_id, {"attached": true, "nodePath": node_path, "scriptPath": script_path})


func _cmd_select_nodes(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var selection: EditorSelection = EditorInterface.get_selection()
	selection.clear()
	var paths: Array = params.get("nodePaths", []) if params.get("nodePaths", null) is Array else []
	var selected: Array[String] = []
	for p: Variant in paths:
		var node: Node = _resolve_edited_node(str(p))
		if node != null:
			selection.add_node(node)
			selected.append(str(p))
	JsonRpc.send_result(peer, req_id, {"selected": selected})


func _cmd_play(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var action: String = str(params.get("action", "play_main"))
	match action:
		"play_main":
			EditorInterface.play_main_scene()
		"play_current":
			EditorInterface.play_current_scene()
		"stop":
			EditorInterface.stop_playing_scene()
		_:
			JsonRpc.send_error(peer, req_id, -32602, "Invalid action: %s" % action)
			return
	JsonRpc.send_result(peer, req_id, {"ok": true, "action": action})


func _cmd_screenshot_viewport(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var raw_path: String = str(params.get("outputPath", "user://mcp_editor_viewport.png"))
	var output_path: String = JsonRpc.sanitize_output_path(raw_path)
	if output_path.is_empty():
		JsonRpc.send_error(peer, req_id, -32602, "Invalid outputPath: must be a .png path under user:// or res:// with no '..' segments.")
		return
	var vp: Viewport = EditorInterface.get_editor_viewport_2d()
	if EditorInterface.get_edited_scene_root() is Node3D:
		vp = EditorInterface.get_editor_viewport_3d(0)
	if vp == null:
		JsonRpc.send_error(peer, req_id, -32003, "No active editor viewport available.")
		return
	var tex: ViewportTexture = vp.get_texture()
	var img: Image = tex.get_image()
	if img == null or img.is_empty():
		JsonRpc.send_error(peer, req_id, -32003, "Failed to read viewport image.")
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
	var result: Variant = expr.execute([], EditorInterface.get_edited_scene_root(), true)
	if expr.has_execute_failed():
		JsonRpc.send_error(peer, req_id, -32004, "Expression execute error: %s" % expr.get_error_text())
		return
	JsonRpc.send_result(peer, req_id, {"value": result})


func _cmd_lookup_api(peer: StreamPeerTCP, req_id: Variant, params: Dictionary) -> void:
	var cls_name: String = str(params.get("className", ""))
	var include_inherited: bool = bool(params.get("includeInherited", false))
	var cls: StringName = StringName(cls_name)
	if not ClassDB.class_exists(cls):
		JsonRpc.send_result(peer, req_id, {"found": false, "className": cls_name})
		return
	var no_inheritance: bool = not include_inherited
	var methods: Array[String] = []
	for m: Dictionary in ClassDB.class_get_method_list(cls, no_inheritance):
		methods.append(str(m.get("name", "")))
	var props: Array[String] = []
	for p: Dictionary in ClassDB.class_get_property_list(cls, no_inheritance):
		props.append(str(p.get("name", "")))
	var sigs: Array[String] = []
	for s: Dictionary in ClassDB.class_get_signal_list(cls, no_inheritance):
		sigs.append(str(s.get("name", "")))
	JsonRpc.send_result(peer, req_id, {
		"found": true,
		"className": cls_name,
		"parent": String(ClassDB.get_parent_class(cls)),
		"methods": methods,
		"properties": props,
		"signals": sigs,
	})
