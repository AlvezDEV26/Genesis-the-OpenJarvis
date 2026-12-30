# Genesis Computer Control MCP

Servidor MCP local para Windows 11 + OpenCode. O OpenCode inicia o processo Python por STDIO e expõe 10 ferramentas `genesis_*` para controle local do computador (mouse, teclado, scroll, clipboard texto, abertura de URL pública, informações do sistema e processos). Não há backend, IA, GPU, rede própria ou elevação de privilégio.

## Conteúdo do pacote

- `run.py` — entrada STDIO.
- `genesis_mcp/` — servidor MCP e ferramentas.
- `requirements.txt` / `requirements.lock` — dependências Python.
- `Install-MCP.ps1` — cria `.venv` e instala dependências com `uv`.
- `opencode.mcp.template.jsonc` — trecho de configuração MCP para o OpenCode.

## Requisitos

- Windows 11 x64.
- CPython 3.15 x64 (testado com 3.15.3).
- `uv` disponível no PATH.
- Sessão gráfica desbloqueada (o controle de mouse/teclado/clipboard exige desktop interativo).

## Instalação

No PowerShell, dentro desta pasta:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\Install-MCP.ps1
```

O script cria `.venv` nesta pasta e instala as dependências fixadas em `requirements.lock`.

## Registro no OpenCode

O script `Install-MCP.ps1` gera `opencode.mcp.generated.jsonc` com os caminhos absolutos desta instalação. Mescle o bloco `mcp.servers.genesis` e a regra `permissions` no seu `opencode.jsonc` (ou use o instalador da Genesis Suite, que faz isso com validação).

Exemplo de comando (caminhos separados, sem shell):

```json
"command": ["C:/caminho/Genesis-MCP/.venv/Scripts/python.exe", "-E", "-s", "-B", "C:/caminho/Genesis-MCP/run.py"]
```

Mantenha `codemode: false` e timeouts. Mantenha a permissão `ask` para `genesis_*` por padrão.

## Segurança

- O MCP não confirma ações por conta própria; a decisão de permitir cabe ao cliente OpenCode.
- `clipboard_read` pode expor segredos ao modelo.
- `clipboard_write` substitui o conteúdo do clipboard.
- `web_open` só aceita URL HTTP(S) pública canônica (sem credenciais/hosts locais/privados) e abre no navegador padrão.
- Ferramentas de ação podem afetar a janela ativa. Não aprove pedidos inesperados.
- Fail-safe do PyAutoGUI: mover o cursor para um canto do monitor primário interrompe a automação.

## Verificação rápida

Depois de registrar no OpenCode:

```powershell
opencode mcp list
```

No OpenCode, use `/mcps` e faça um teste de baixo impacto: `Use somente genesis_system_info e informe a RAM total`.
