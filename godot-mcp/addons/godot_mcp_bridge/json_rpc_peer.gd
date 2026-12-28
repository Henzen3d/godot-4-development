@tool
class_name McpJsonRpcPeer
extends RefCounted

## Shared NDJSON JSON-RPC 2.0 helpers and Variant <-> JSON codecs for Godot 4.x.

const MAX_BUFFER_BYTES: int = 1048576
const MAX_CLIENTS: int = 8
const MAX_TREE_DEPTH: int = 64


static func generate_session_token() -> String:
	var crypto := Crypto.new()
	return crypto.generate_random_bytes(16).hex_encode()


static func get_default_token_path() -> String:
	var override_path: String = OS.get_environment("GODOT_MCP_TOKEN_FILE").strip_edges()
	if not override_path.is_empty():
		return override_path
	if OS.get_name() == "Windows":
		var appdata: String = OS.get_environment("APPDATA").strip_edges()
		if not appdata.is_empty():
			return appdata.path_join("godot-mcp").path_join("token")
		var userprofile: String = OS.get_environment("USERPROFILE").strip_edges()
		if not userprofile.is_empty():
			return userprofile.path_join(".godot-mcp").path_join("token")
	else:
		var xdg: String = OS.get_environment("XDG_CONFIG_HOME").strip_edges()
		if not xdg.is_empty():
			return xdg.path_join("godot-mcp").path_join("token")
		var home: String = OS.get_environment("HOME").strip_edges()
		if not home.is_empty():
			return home.path_join(".config").path_join("godot-mcp").path_join("token")
	return ""


static func resolve_auth_token() -> Dictionary:
	var env_token: String = OS.get_environment("GODOT_MCP_TOKEN").strip_edges()
	if not env_token.is_empty():
		return {"token": env_token, "source": "env", "path": ""}
	if OS.get_environment("GODOT_MCP_ALLOW_EMPTY_TOKEN") == "1":
		return {"token": "", "source": "allow_empty", "path": ""}
	var token_path: String = get_default_token_path()
	if not token_path.is_empty():
		if FileAccess.file_exists(token_path):
			var f_read := FileAccess.open(token_path, FileAccess.READ)
			if f_read != null:
				var existing: String = f_read.get_as_text().strip_edges()
				f_read.close()
				if existing.length() >= 16:
					return {"token": existing, "source": "file", "path": token_path}
		var new_token: String = generate_session_token()
		var parent_dir: String = token_path.get_base_dir()
		if DirAccess.make_dir_recursive_absolute(parent_dir) == OK:
			var f_write := FileAccess.open(token_path, FileAccess.WRITE)
			if f_write != null:
				f_write.store_string(new_token)
				f_write.close()
				return {"token": new_token, "source": "file_created", "path": token_path}
		return {"token": new_token, "source": "ephemeral", "path": token_path}
	return {"token": generate_session_token(), "source": "ephemeral", "path": ""}


static func sanitize_output_path(output_path: String) -> String:
	var cleaned: String = output_path.strip_edges().replace("\\", "/")
	if cleaned.is_empty():
		return ""
	if not (cleaned.begins_with("user://") or cleaned.begins_with("res://")):
		return ""
	var scheme_end: int = cleaned.find("://") + 3
	var rel: String = cleaned.substr(scheme_end)
	if rel.is_empty() or rel.contains(":"):
		return ""
	for part: String in rel.split("/"):
		if part == ".." or part == ".":
			return ""
	if not rel.to_lower().ends_with(".png"):
		return ""
	return cleaned


static func is_safe_output_path(output_path: String) -> bool:
	return not sanitize_output_path(output_path).is_empty()


static func split_complete_lines(buf: PackedByteArray) -> Dictionary:
	var lines: Array[String] = []
	var start: int = 0
	var size: int = buf.size()
	for i: int in range(size):
		if buf[i] == 10: # '\n'
			var line_bytes: PackedByteArray = buf.slice(start, i)
			lines.append(line_bytes.get_string_from_utf8().strip_edges())
			start = i + 1
	return {
		"lines": lines,
		"rest": buf.slice(start, size) if start < size else PackedByteArray(),
	}


static func tokens_match(expected: String, provided: String) -> bool:
	if expected.is_empty():
		return true
	var a: PackedByteArray = expected.to_utf8_buffer()
	var b: PackedByteArray = provided.to_utf8_buffer()
	if a.size() != b.size():
		return false
	var diff: int = 0
	for i: int in range(a.size()):
		diff |= a[i] ^ b[i]
	return diff == 0


static func decode_variant(value: Variant) -> Variant:
	if value is Dictionary:
		var d: Dictionary = value
		var type_tag: Variant = d.get("_type", "")
		if type_tag is String:
			match type_tag:
				"Vector2":
					return Vector2(float(d.get("x", 0.0)), float(d.get("y", 0.0)))
				"Vector2i":
					return Vector2i(int(d.get("x", 0)), int(d.get("y", 0)))
				"Vector3":
					return Vector3(float(d.get("x", 0.0)), float(d.get("y", 0.0)), float(d.get("z", 0.0)))
				"Vector3i":
					return Vector3i(int(d.get("x", 0)), int(d.get("y", 0)), int(d.get("z", 0)))
				"Color":
					return Color(float(d.get("r", 1.0)), float(d.get("g", 1.0)), float(d.get("b", 1.0)), float(d.get("a", 1.0)))
				"Rect2":
					return Rect2(float(d.get("x", 0.0)), float(d.get("y", 0.0)), float(d.get("w", 0.0)), float(d.get("h", 0.0)))
				"NodePath":
					return NodePath(str(d.get("path", "")))
	return value


static func encode_variant(value: Variant) -> Variant:
	if value == null or value is bool or value is int or value is float or value is String:
		return value
	if value is Vector2:
		var v: Vector2 = value
		return {"_type": "Vector2", "x": v.x, "y": v.y}
	if value is Vector2i:
		var v: Vector2i = value
		return {"_type": "Vector2i", "x": v.x, "y": v.y}
	if value is Vector3:
		var v: Vector3 = value
		return {"_type": "Vector3", "x": v.x, "y": v.y, "z": v.z}
	if value is Vector3i:
		var v: Vector3i = value
		return {"_type": "Vector3i", "x": v.x, "y": v.y, "z": v.z}
	if value is Color:
		var c: Color = value
		return {"_type": "Color", "r": c.r, "g": c.g, "b": c.b, "a": c.a}
	if value is Rect2:
		var r: Rect2 = value
		return {"_type": "Rect2", "x": r.position.x, "y": r.position.y, "w": r.size.x, "h": r.size.y}
	if value is NodePath:
		return str(value)
	if value is Resource:
		var res: Resource = value
		return {"_type": "Resource", "class": res.get_class(), "path": res.resource_path}
	if value is Array:
		var out: Array = []
		for item: Variant in value:
			out.append(encode_variant(item))
		return out
	if value is Dictionary:
		var out_dict: Dictionary = {}
		for k: Variant in value.keys():
			out_dict[str(k)] = encode_variant(value[k])
		return out_dict
	return str(value)


static func serialize_node_tree(node: Node, max_depth: int, current_depth: int = 0) -> Dictionary:
	var script_res: Variant = node.get_script()
	var script_path: String = ""
	if script_res is Script:
		script_path = (script_res as Script).resource_path

	var info: Dictionary = {
		"name": String(node.name),
		"type": node.get_class(),
		"path": String(node.get_path()) if node.is_inside_tree() else String(node.name),
		"script": script_path,
		"children": [],
	}

	if current_depth < max_depth:
		var children_arr: Array = []
		for child: Node in node.get_children():
			children_arr.append(serialize_node_tree(child, max_depth, current_depth + 1))
		info["children"] = children_arr

	return info


static func send_result(peer: StreamPeerTCP, id: Variant, result: Variant) -> void:
	var msg: Dictionary = {
		"jsonrpc": "2.0",
		"id": id,
		"result": encode_variant(result),
	}
	var bytes: PackedByteArray = (JSON.stringify(msg) + "\n").to_utf8_buffer()
	peer.put_data(bytes)


static func send_error(peer: StreamPeerTCP, id: Variant, code: int, message: String) -> void:
	var msg: Dictionary = {
		"jsonrpc": "2.0",
		"id": id,
		"error": {
			"code": code,
			"message": message,
		},
	}
	var bytes: PackedByteArray = (JSON.stringify(msg) + "\n").to_utf8_buffer()
	peer.put_data(bytes)
