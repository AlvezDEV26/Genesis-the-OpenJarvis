# Genesis Suite (pacote de distribuição)

Use **AI-Genesis-Setup.exe** na pasta de distribuição para instalar pelo painel Electron. Não é necessário instalar Python, uv ou ferramentas de desenvolvimento para usar o aplicativo. Consulte o [guia do AI Gênesis, dos testes e do build](desktop/README.md).

Esta pasta reúne os componentes do Genesis Suite para Windows 11:

- **OpenCode-Infinite.exe** — já incluído (não modificado por este pacote).
- **Genesis-MCP** — servidor MCP local (Python/STDIO) que dá ao OpenCode ferramentas `genesis_*` de controle do computador.
- **Genesis-Voice** — app de bandeja (Windows x64) para falar com o OpenCode por voz (Parakeet/Hex + MagpieTTS/NeMo).
- **JARVIS MODE / SAFE MODE** — mecanismo existente (`config/Genesis-Mode.ps1`) que alterna a permissão global `genesis_*` entre `allow` (JARVIS) e `ask` (SAFE).

## O que é JARVIS / SAFE (mecanismo existente)

O script `config/Genesis-Mode.ps1` (copiado do sistema já funcionando) **não cria um novo sistema de permissões**. Ele apenas edita a regra global `genesis_*` no `opencode.jsonc` do usuário:

- **SAFE MODE (`ask`)**: o OpenCode pede confirmação a cada chamada de ferramenta `genesis_*`. **Padrão.**
- **JARVIS MODE (`allow`)**: permite controle automático sem confirmação individual. **Risco alto** (mouse/teclado/clipboard/abertura de URL).

O script valida a estrutura do JSONC antes/depois, faz alteração mínima (preserva formatação/BOM quando possível), usa mutex e confirma a mudança. Ele também avisa: regras de projeto/agente e aprovações salvas podem mudar o resultado; reinicie o OpenCode se a sessão não atualizar.

Os atalhos de desktop usam o mesmo comando dos atalhos originais, apenas com o caminho adaptado para o `Genesis-Mode.ps1` instalado no computador de destino:

```text
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "<config>\Genesis-Mode.ps1" -Mode SAFE|JARVIS -Show
```

## Procedimento legado em PowerShell

Os scripts originais são mantidos para referência. O painel Electron faz o provisionamento e preserva comentários JSONC. O instalador legado em PowerShell reserializa a configuração e não define o protocolo exigido pela nova distribuição.

1. Instale pré-requisitos (ver abaixo).
2. Abra PowerShell e execute:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
cd <caminho>\Genesis-Suite
.\Install-GenesisSuite.ps1
```

O instalador:
- instala o MCP (venv + deps),
- faz backup do `opencode.jsonc`,
- registra/mescla o servidor `genesis` no OpenCode,
- instala `Genesis-Mode.ps1` no diretório de config do OpenCode (se não existir),
- cria/atualiza atalhos SAFE/JARVIS na Área de Trabalho,
- aplica **SAFE MODE por padrão**.

Para aplicar JARVIS explicitamente na instalação (não recomendado): `.\Install-GenesisSuite.ps1 -SetJarvis`.

## Pré-requisitos

### Comuns
- Windows 11 x64.
- OpenCode Desktop/CLI com suporte ao config usado (`opencode.jsonc` em `%USERPROFILE%\.config\opencode` por padrão). O Gênesis Voice foi validado com OpenCode **2.66.1**.

### Genesis MCP
- CPython 3.15 x64 + `uv` no PATH (para instalar o lock).
- Sessão gráfica desbloqueada (mouse/teclado/clipboard).

### Gênesis Voice
- Microfone e saída de áudio funcionando.
- OpenCode rodando no mesmo usuário.
- **NeMoSpeech runtime + modelos NVIDIA Magpie/NanoCodec** (não incluídos neste pacote por tamanho/licença; ver `docs/MODELOS-E-LICENCAS.md`).
- GPU NVIDIA compatível + driver para o caminho CUDA usado pelo NeMoSpeech local (Magpie é carregado com CUDA no código atual).
- .NET Framework 4.x (normalmente já presente no Windows 11).

## Instalação do Gênesis Voice

O binário do Voice está em `Genesis-Voice\bin\GenesisVoice.exe`, com o motor Hex privado e o modelo Parakeet empacotados em `Genesis-Voice\bin\engine\`.

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\Install-Voice.ps1 -NemoBin "C:\Users\<voce>\AppData\Local\Programs\NeMoSpeech\bin" -Models "C:\Users\<voce>\AppData\Local\NeMoSpeech\models\nvidia" -CreateDesktopShortcuts
```

O instalador copia o app para `%LOCALAPPDATA%\GenesisSuite\Genesis-Voice` (sem sobrescrever `settings.json`/`session.json` existentes) e ajusta `NemoBin`/`Models`.

## Uso rápido

1. Abra o OpenCode.
2. Confirme o MCP: `opencode mcp list` deve mostrar `genesis connected` (pode levar alguns segundos).
3. Execute `Genesis-Voice\bin\GenesisVoice.exe` (ou o instalado).
4. No menu da bandeja, escolha a sessão do OpenCode.
5. **Alt esquerdo**: inicia/encerra escuta. Fale e faça pausa; a resposta é falada. **Esc** interrompe áudio local.
6. Use **SAFE MODE** no dia a dia. Mude para **JARVIS MODE** só quando quiser autorizar o controle automático.

## Segurança

- Não aprove ações inesperadas do MCP. Revise a chamada antes de permitir.
- `clipboard_read` pode expor segredos ao modelo.
- Em JARVIS MODE, o computador pode ser controlado sem confirmação individual.
- O Voice pode enviar transcrições ao OpenCode; ferramentas/serviços configurados no OpenCode podem ter custo e efeitos reais.
- O pacote não inclui `session.json`, logs, histórico, `.env`, tokens ou credenciais.

## Estrutura

```text
Genesis-Suite/
  OpenCode-Infinite.exe
  Install-GenesisSuite.ps1
  Install-Voice.ps1
  README.md
  THIRD_PARTY_NOTICES.md
  config/
    Genesis-Mode.ps1              # mecanismo JARVIS/SAFE existente (copiado sem alteração)
  Genesis-MCP/
    run.py
    genesis_mcp/
    requirements.txt / requirements.lock
    Install-MCP.ps1
    opencode.mcp.template.jsonc
  Genesis-Voice/
    bin/
      GenesisVoice.exe
      settings.json               # template limpo
      LICENSE / THIRD_PARTY_NOTICES.md
      engine/hex.exe + parakeet + .verified.json
    licenses/nemo-speech/         # licenças/notices do NeMoSpeech local
  docs/
    MODELOS-E-LICENCAS.md
```
