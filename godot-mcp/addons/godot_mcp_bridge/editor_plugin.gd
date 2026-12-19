@tool
extends EditorPlugin

const EditorServerScript := preload("res://addons/godot_mcp_bridge/editor_server.gd")

var _server: Node = null


func _enter_tree() -> void:
	_server = EditorServerScript.new()
	_server.name = "McpEditorServer"
	_server.call("setup", get_undo_redo())
	add_child(_server)
	print("[Godot MCP Bridge] Editor plugin enabled.")


func _exit_tree() -> void:
	if _server != null:
		_server.call("stop_server")
		_server.queue_free()
		_server = null
	print("[Godot MCP Bridge] Editor plugin disabled.")
