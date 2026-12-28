# Godot MCP Server (Node.js sem dependências + EditorPlugin & Runtime Bridge GDScript)

> **[English (Padrão)](README.md) · [Português (BR)](README.pt-BR.md)**

Um servidor **Model Context Protocol (MCP)** leve e **sem dependências externas** (Node.js 20+ puro + addon GDScript 2.0) para desenvolvimento de jogos no **Godot 4.x** com IA — **sem `npm install` e sem precisar de `.NET`**.

- **Camada Headless / Arquivos:** edita `project.godot`, `InputMap`, autoloads, `.tscn` (sem `load_steps` legado), `.tres`, valida GDScript, coleta diagnósticos, roda testes (GUT/gdUnit4/script) e exporta builds.
- **EditorPlugin (`127.0.0.1:6550`) + Runtime Bridge (`127.0.0.1:9090`):** addon GDScript 2.0 puro com **Undo/Redo nativo**, inspeção da `SceneTree` viva, captura real de erros via `OS.add_logger()` (**Godot 4.5+**), injeção de `InputEventAction`, screenshots e `eval` de expressão única. Testado no **Godot 4.8-stable**.
- **Modo Compacto (`GODOT_MCP_TOOL_MODE=compact`):** expõe apenas 2 ferramentas (`godot_catalog` + `godot_call`) para economizar tokens.

---

## Configuração Rápida

Veja os modelos prontos em [`examples/`](examples/) (`mcp-config.full.json`, `mcp-config.compact.json`, `mcp-config.windows.json`):

```json
{
  "mcpServers": {
    "godot": {
      "command": "node",
      "args": ["/caminho/absoluto/para/godot-4-development/godot-mcp/src/server.mjs"],
      "env": {
        "GODOT_PATH": "/caminho/absoluto/para/godot",
        "GODOT_MCP_TOOL_MODE": "compact"
      }
    }
  }
}
```

> **Windows:** aponte `GODOT_PATH` para `Godot_v4.8-stable_win64_console.exe` e escape barras invertidas (`\\`) no JSON. Para exemplos de Claude Code CLI, Codex TOML e VS Code `.vscode/mcp.json`, veja a [versão em inglês](README.md#quick-setup).

## Instalar o Addon Bridge no Projeto Godot

Chame `bridge_install` passando `projectPath` (ou copie `addons/godot_mcp_bridge/` manualmente). O plugin do editor preserva outros plugins já ativos em `project.godot`. Antes de publicar seu jogo, execute **`bridge_uninstall`**.

## Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `GODOT_PATH` | auto-detectado | Caminho absoluto para o executável do Godot |
| `GODOT_MCP_TOOL_MODE` | `full` | `full` (65 tools) ou `compact` (`godot_catalog` + `godot_call`) |
| `GODOT_MCP_ALLOWED_DIRS` | sem restrição | Pastas permitidas (`;` ou `,` no Windows; `:` ou `,` no Linux/macOS) |
| `GODOT_MCP_TOKEN` | vazio (desativado) | Token secreto opcional exigido em cada requisição do bridge |
| `GODOT_MCP_EDITOR_PORT` | `6550` | Porta loopback do plugin do editor |
| `GODOT_MCP_RUNTIME_PORT` | `9090` | Porta loopback do runtime bridge |
| `GODOT_MCP_BRIDGE_TIMEOUT_MS` | `10000` | Timeout (ms) das chamadas TCP ao bridge |
| `GODOT_MCP_CLI_TIMEOUT_MS` | `60000` | Timeout (ms) dos comandos CLI headless |
| `GODOT_MCP_DEBUG` | `false` | Logs de depuração no `stderr` |

## Testes

```bash
npm --prefix godot-mcp test
```

## Segurança

- Os servidores TCP escutam **estritamente em `127.0.0.1`**, desconectam imediatamente linhas não-JSON/HTTP (bloqueando `POST` cross-origin do navegador) e limitam buffer em **1 MB** e clientes em **8**.
- `runtime_bridge.gd` não inicia em builds de release (`OS.is_debug_build()`).
- Token opcional **`GODOT_MCP_TOKEN`** com comparação em tempo constante.
- Proteção contra *path traversal* (`res://`, `GODOT_MCP_ALLOWED_DIRS`), paths de screenshot restritos a `.png` em `user://`/`res://` sem `..`, e escritas atômicas. Consulte [`../SECURITY.md`](../SECURITY.md).

## Licença

[MIT](../LICENSE) · Voltar para [`godot-4-development`](../README.md)
