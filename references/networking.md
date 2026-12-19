# Networking — Multiplayer, RPCs, MultiplayerSpawner & HTTP

## Purpose

Provide modern patterns for high-level multiplayer and Web/REST API integration in Godot Engine 4.x.

---

## 1. Godot 4 Multiplayer Architecture

Godot 4 introduces declarative node systems for state synchronization and dynamic scene spawning:

```mermaid
graph LR
    Server["Server (Authority: ID 1)"] <--> PeerA["Client A (ID: 1024)"]
    Server <--> PeerB["Client B (ID: 2048)"]
    
    subgraph Declarative Sync
        MultiplayerSpawner[MultiplayerSpawner: Replicates spawning/despawning of entities]
        MultiplayerSynchronizer[MultiplayerSynchronizer: Replicates continuous properties e.g. transforms]
    end
```

---

## 2. Server and Client Setup (ENet)

```gdscript
extends Node

const DEFAULT_PORT: int = 8910
const MAX_CLIENTS: int = 4

func start_server() -> void:
    var peer := ENetMultiplayerPeer.new()
    var error := peer.create_server(DEFAULT_PORT, MAX_CLIENTS)
    if error != OK:
        push_error("Failed to start server: %d" % error)
        return
    
    multiplayer.multiplayer_peer = peer
    if not multiplayer.peer_connected.is_connected(_on_peer_connected):
        multiplayer.peer_connected.connect(_on_peer_connected)
    if not multiplayer.peer_disconnected.is_connected(_on_peer_disconnected):
        multiplayer.peer_disconnected.connect(_on_peer_disconnected)
    print("Server started on port ", DEFAULT_PORT)

func join_server(address: String = "127.0.0.1") -> void:
    var peer := ENetMultiplayerPeer.new()
    var error := peer.create_client(address, DEFAULT_PORT)
    if error != OK:
        push_error("Failed to connect: %d" % error)
        return
    
    multiplayer.multiplayer_peer = peer
    if not multiplayer.connected_to_server.is_connected(_on_connected_to_server):
        multiplayer.connected_to_server.connect(_on_connected_to_server)
    if not multiplayer.connection_failed.is_connected(_on_connection_failed):
        multiplayer.connection_failed.connect(_on_connection_failed)

func _on_connected_to_server() -> void:
    print("Connected successfully!")

func _on_connection_failed() -> void:
    push_error("Connection failed")

func _on_peer_connected(id: int) -> void:
    print("Client connected: ", id)

func _on_peer_disconnected(id: int) -> void:
    print("Client disconnected: ", id)
```

---

## 3. RPC Annotations in Godot 4

In Godot 4, use the `@rpc(...)` annotation with explicit permissions:

```gdscript
# Only node authority can call; executed on all peers + local machine reliably
@rpc("authority", "call_local", "reliable")
func update_game_state(new_state: String) -> void:
    print("New game state: ", new_state)

# Any client can invoke on server (e.g., player input/actions)
@rpc("any_peer", "call_remote", "unreliable_ordered")
func send_input_to_server(direction: Vector2) -> void:
    var sender_id := multiplayer.get_remote_sender_id()
    if multiplayer.is_server():
        process_player_input(sender_id, direction)
```

### RPC Modes:
- **Authority:** `"authority"` (default) vs `"any_peer"`.
- **Execution:** `"call_remote"` (remotes only) vs `"call_local"` (remotes + local caller).
- **Transfer Mode:** `"reliable"` (TCP-like, guaranteed) vs `"unreliable"` / `"unreliable_ordered"` (UDP-like, fast, for continuous transforms).

---

## 4. `MultiplayerSpawner` and `MultiplayerSynchronizer`

1. **`MultiplayerSpawner`:**
   - Set `spawn_path` to the container holding dynamic entities (e.g., `../PlayersContainer`).
   - Add `res://scenes/player.tscn` to the `Auto Spawn List`.
   - When the server calls `players_container.add_child(player, true)`, the scene is automatically instantiated and replicated across all connected peers.

2. **`MultiplayerSynchronizer`:**
   - Add as child of `Player`.
   - In Inspector, define the properties to synchronize (e.g., `:position`, `:velocity`, `:rotation`).
   - Configure the sync rate to preserve bandwidth: `replication_interval` is in **seconds** and defaults to `0.0` (replicate on every network frame). Set `replication_interval = 0.05` for 20 Hz.

---

> **Authority check:** property replication and RPCs only apply on the multiplayer authority (`set_multiplayer_authority()`). Server-spawned entities are owned by the server (`1`) by default — call `player.set_multiplayer_authority(peer_id)` on the server when the client should drive its own input/transform.

## 5. Web & REST API Integration (`HTTPRequest`)

```gdscript
extends Node

@onready var http_request: HTTPRequest = %HTTPRequest

func _ready() -> void:
    # Connect once. A one-shot connection (CONNECT_ONE_SHOT) stays connected if
    # request() fails, so the next call would error on "already connected".
    http_request.request_completed.connect(_on_request_completed)

func fetch_leaderboard() -> void:
    if http_request.requesting:
        return # HTTPRequest allows only one active request at a time
    var headers: PackedStringArray = ["Content-Type: application/json"]
    var error := http_request.request("https://api.mygame.com/scores", headers, HTTPClient.METHOD_GET)
    if error != OK:
        push_error("Error sending HTTP request: %s" % error_string(error))

func _on_request_completed(result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
    if result != HTTPRequest.RESULT_SUCCESS or response_code != 200:
        push_error("HTTP Error: result=%d, response_code=%d" % [result, response_code])
        return
    
    var json_string := body.get_string_from_utf8()
    var json_data: Variant = JSON.parse_string(json_string)
    if json_data == null:
        push_error("Invalid JSON in leaderboard response")
        return
    if json_data is Array:
        print("Leaderboard received: ", json_data)
```

> `HTTPRequest` only works on desktop/mobile/native exports where the request node is in the SceneTree; on Web it relies on the browser's fetch, so the remote server must allow CORS. For finer control (streaming, custom verbs, headers) use `HTTPClient` directly.
