# Avisos de terceiros — Genesis Suite

Este pacote agrega componentes com licenças diferentes. Leia também os notices de cada subcomponente.

## Componentes incluídos

### OpenCode-Infinite.exe
- Binário incluído na distribuição conforme fornecido. **A licença/notice upstream do OpenCode Infinite deve ser confirmada e incluída antes de distribuição pública.** (Não auditado neste preparo.)

### Genesis Computer Control MCP
- Código do pacote Genesis MCP neste repositório/projeto (ver contexto do projeto). 
- Dependências Python (instaladas pelo instalador a partir de `requirements.lock`): mcp, pydantic, PyAutoGUI, pyperclip, psutil e transitivas (incluindo pywin32, cryptography, httpx2/httpcore2, etc.). Cada dependência mantém sua própria licença. Antes de distribuição pública com dependências embutidas, gere/inclua um inventário de licenças das wheels/SDists instaladas.

### Gênesis Voice
- **Hex 3.9.1** (motor embutido e base do app): Copyright (c) 2026 Christopher Langton. Licença MIT. Ver `Genesis-Voice/bin/LICENSE` e `Genesis-Voice/bin/THIRD_PARTY_NOTICES.md`.
- O `THIRD_PARTY_NOTICES.md` do Hex inclui avisos para componentes/modelos de terceiros usados pelo ecossistema Hex (incluindo transcribe.cpp/ggml e modelos Parakeet conforme indicado).

### NeMoSpeech (runtime local, referência de licenças)
- NeMo-Speech.cpp runtime/binários locais: avisos copiados em `Genesis-Voice/licenses/nemo-speech/` (LICENSE Apache-2.0, NOTICE, THIRD_PARTY_NOTICES, licenças de dependências/vcpkg/cuda-runtime conforme instalação local).
- **Importante:** o pacote não inclui os binários/modelos NeMoSpeech; se você redistribuir esses binários/modelos, inclua as licenças/notices aplicáveis e cumpra os termos (incluindo NVIDIA CUDA EULA e licenças dos modelos NVIDIA).

## Modelos

### Incluído
- Parakeet TDT 0.6B v3 Q8_0 GGUF (usado pelo Hex). Ver notices do Hex e termos upstream (CC-BY-4.0 conforme notice Hex/modelo).

### Não incluídos (instalação separada)
- NVIDIA MagpieTTS Multilingual 357M (v2607) e NVIDIA NanoCodec 22kHz 1.89kbps 21.5fps: licenças/model terms NVIDIA (confirmar antes de redistribuir).
- Tokenizador/dicionários do Magpie conforme pacote do modelo.

## Genesis-Mode.ps1 (JARVIS/SAFE)
- Script operacional existente no ambiente do usuário, copiado para reutilização na distribuição. Revisar a política/licença interna do projeto antes de publicação pública.

## Sem garantias
Consulte os arquivos de licença de cada componente. Este arquivo é um índice prático, não substitui os textos legais completos.
