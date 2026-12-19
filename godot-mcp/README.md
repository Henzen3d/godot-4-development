# Godot 4.8 MCP (Zero-Dependency Node.js + GDScript EditorPlugin + Runtime Bridge)

Um servidor **Model Context Protocol (MCP)** completo, leve e **sem dependências externas** (Node.js 20+ puro + addon GDScript 2.0) feito sob medida para desenvolvimento de jogos com IA no **Godot 4.8 padrão (GDScript)** — sem precisar da versão .NET/C#.

Ele combina o melhor das duas abordagens:
- **Camada Headless / Arquivos** (inspirada no `tugcantopaloglu/godot-mcp`): inspeciona/edita `project.godot`, `InputMap`, `.tscn` (sem `load_steps` legado), `.tres`, valida GDScript, coleta diagnósticos, roda testes (GUT/gdUnit4/script) e exporta builds.
- **Plugin do Editor + Runtime Bridge** (inspirado no `IvanMurzak/Godot-MCP`): addon GDScript 2.0 puro que roda dentro do Godot Editor (`127.0.0.1:6550`) com **Undo/Redo nativo** e dentro do jogo em execução (`127.0.0.1:9090`) com inspeção da `SceneTree` viva, injeção de input, screenshots e `eval`.
- **Modo Compacto (`GODOT_MCP_TOOL_MODE=compact`)**: expõe apenas 2 ferramentas (`godot_catalog` + `godot_call`) para economizar tokens de contexto.

---

## Como usar

### 1. Configurar o cliente MCP (Antigravity, Cursor, Claude Code, Hermes, VS Code)

Use um dos arquivos prontos em [examples/](file:///d:/Projetos/godot-4-development/godot-mcp/examples/):

```json
{
  "mcpServers": {
    "godot-4-8": {
      "command": "node",
      "args": ["d:/Projetos/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "C:\\Caminho\\Para\\Godot_v4.8-stable_win64_console.exe",
        "GODOT_MCP_TOOL_MODE": "full"
      }
    }
  }
}
```

> **Dica:** Para economizar tokens de contexto, troque `GODOT_MCP_TOOL_MODE` para `"compact"`. O agente passa a descobrir qualquer tool via `godot_catalog` e executá-la via `godot_call`.

### 2. Instalar o plugin no seu projeto Godot 4.8

Peça ao agente para chamar `bridge_install` passando o caminho do seu projeto Godot (ex.: `D:\MeusJogos\MeuJogo`), ou copie manualmente `addons/godot_mcp_bridge/` para o seu projeto.

- **Editor Plugin** (`127.0.0.1:6550`): habilitado em `Project > Project Settings > Plugins > Godot MCP Bridge`.
- **Runtime Bridge** (`127.0.0.1:9090`): registrado como autoload `McpRuntimeBridge`.

Para remover depois antes de publicar o jogo, use `bridge_uninstall`.

---

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `GODOT_PATH` | auto-detectado | Caminho para o executável do Godot 4.8 |
| `GODOT_MCP_TOOL_MODE` | `full` | `full` (todas as tools) ou `compact` (`godot_catalog` + `godot_call`) |
| `GODOT_MCP_ALLOWED_DIRS` | sem restrição | Lista de pastas permitidas (`;` no Windows, `:` no Linux/macOS) |
| `GODOT_MCP_EDITOR_PORT` | `6550` | Porta loopback do plugin do editor |
| `GODOT_MCP_RUNTIME_PORT` | `9090` | Porta loopback do runtime bridge |
| `GODOT_MCP_DEBUG` | `false` | Logs de depuração no `stderr` |

---

## Catálogo de Tools (65 operações)

- **Projeto, Autoload, Pastas & InputMap (13):** `godot_detect_info`, `project_list_files`, `project_search`, `project_read_file`, `project_write_file`, `project_edit_file`, `project_get_settings`, `project_set_setting`, `input_map_list`, `input_map_set_action`, `autoload_manage`, `project_create_folder_layout`, `project_rename_file` (preserva `.uid` + atualiza referências)
- **Cenas, Sinais & Resources (7):** `scene_inspect`, `scene_create`, `scene_add_node`, `scene_remove_node`, `scene_set_node_property`, `signal_connect_in_scene`, `resource_create`
- **Scripts, LSP, Inteligência, Diagnósticos, Testes & Export (11):** `script_validate`, `gdscript_scaffold`, `gdscript_rename_symbol`, `gdscript_lsp`, `lookup_godot_api` (`ClassDB` ao vivo ou headless), `project_import_assets`, `project_diagnostics`, `project_run_tests`, `capture_movie`, `godot_run_headless_script`, `project_export`
- **Subsistemas Godot 4.8 (6):** `physics_set_layer_names`, `audio_create_bus_layout`, `audio_list_buses`, `shader_create`, `ui_create_theme` (com suporte a `pressed_sound`/`hover_sound` do Godot 4.8), `animation_inspect`
- **Bridge & Execução (5):** `bridge_status`, `bridge_install`, `bridge_uninstall`, `project_run`, `project_stop`
- **Editor ao Vivo — TCP 6550 com Undo/Redo (13):** `editor_get_state`, `editor_get_scene_tree`, `editor_open_scene`, `editor_save_scene`, `editor_add_node`, `editor_remove_node`, `editor_set_property`, `editor_attach_script`, `editor_select_nodes`, `editor_play`, `editor_screenshot_viewport`, `editor_filesystem_scan`, `editor_eval`
- **Runtime ao Vivo — TCP 9090 (10):** `game_get_state`, `game_get_scene_tree`, `game_get_node`, `game_set_node_property`, `game_call_method`, `game_inject_input`, `game_screenshot`, `game_eval`, `game_get_logs`, `game_control`

---

## Testes

```powershell
cd d:\Projetos\godot-4-development\godot-mcp
npm test
```

## Segurança

- Os servidores TCP do plugin e do runtime escutam **estritamente em `127.0.0.1`**.
- Todas as operações de arquivo bloqueiam *path traversal* fora de `res://` e respeitam `GODOT_MCP_ALLOWED_DIRS`.
- Escritas de arquivos são atômicas (via arquivo temporário + rename).
