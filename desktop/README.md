# AI Gênesis

O instalador `AI-Genesis-Setup.exe` instala o gerenciador Electron para o usuário atual do Windows 11 x64. A primeira instalação dos componentes usa a internet. Não é preciso abrir um terminal.

## Uso

1. Confira o diagnóstico. Se o OpenCode Infinite estiver ausente, escolha **Instalar OpenCode**, conclua o assistente original e clique em **Verificar novamente**. Em **Componentes** é possível selecionar o executável instalado e o arquivo `opencode.jsonc` ou `opencode.json`.
2. Selecione **Instalar conjunto** ou instale o MCP e o Voice separadamente. Confira o caminho apresentado antes de confirmar. Se não houver configuração existente, o painel pede confirmação para criar a configuração padrão.
3. Acompanhe **Atividade**. Os downloads mostram os bytes recebidos. As etapas sem duração conhecida usam uma barra indeterminada. Repita a operação para retomar downloads interrompidos.
4. Abra ou reinicie o OpenCode e verifique novamente. **Testar** repete o ensaio local do componente. A conexão do MCP é consultada separadamente. Para usar voz, abra o Voice e escolha a conversa na bandeja. Alt esquerdo alterna a escuta. Esc interrompe a resposta.
5. Em **Permissões**, use SAFE MODE para pedir confirmação a cada chamada. O painel consulta o modo existente ao abrir. Instalar, reparar ou aplicar outra versão do MCP ativa SAFE MODE. JARVIS MODE exige confirmação separada e permite controle automático do computador e da área de transferência. Regras de projeto, agentes e aprovações anteriores podem afetar o resultado.

## Operação e recuperação

- A pasta privada é `%LOCALAPPDATA%\AI-Genesis`. O inventário contém caminhos, versões e datas. Os registros da interface ficam em memória. A instalação exige 1,2 GiB livres para o MCP e 4,5 GiB para o Voice. O provisionamento usa GitHub, PyPI e Hugging Face.
- O painel verifica o nome do produto no executável. Procura pastas de instalação usuais e lê o registro de desinstalação. Para a configuração, prioriza seleção manual, `OPENCODE_CONFIG`, diretórios XDG, a pasta padrão do usuário e AppData. Se houver múltiplas configurações, confira a seleção em **Componentes**.
- O [uv 0.14.0](https://github.com/astral-sh/uv/releases/tag/0.14.0) é verificado e executado pelo caminho absoluto. O comando `uv python install 3.15 --no-bin --no-registry` mantém o Python privado. O painel cria a .venv com Python gerenciado, instala o lock, executa `uv pip check` e exige o catálogo completo pelo SDK MCP. Nenhuma ferramenta de controle é chamada.
- O registro define `mcp.servers.genesis.protocol` como `2026-07-28`. A edição mantém comentários, BOM e outros servidores. O script original `config/Genesis-Mode.ps1` é executado sem alteração sobre uma cópia temporária chamada `opencode.jsonc`. Vírgulas finais são mascaradas nessa cópia por compatibilidade com PowerShell 5.1. Só o trecho editado pelo script volta ao texto original.
- Os backups `opencode.json[c].bak-genesis-*` ficam ao lado do original. Guarde-os com a mesma proteção da configuração. A remoção restaura o registro anterior ou retira o novo. Se o registro foi modificado externamente, a remoção é interrompida. Para restaurar manualmente, feche o OpenCode e compare o backup com a versão atual, preservando edições posteriores.
- O teste local faz uma conexão STDIO. A verificação no OpenCode usa registros locais de serviço, loopback, identidade em `/api/info` e `/api/mcp` para a pasta do usuário. Projetos específicos podem ter outras regras. Se a instância não estiver acessível, o estado fica pendente. O painel só abre o OpenCode a pedido.
- **Reparar** prepara uma nova instalação antes de trocar o inventário. **Atualizar** aplica a versão de componentes do painel instalado. Para receber outra versão, instale um pacote mais recente e selecione **Atualizar**. O OpenCode permanece sob o instalador e o atualizador originais.
- Feche o Voice pela bandeja antes de testar, reparar ou remover. Os ajustes e o vínculo de sessão são preservados nas trocas. **Remover** envia os arquivos gerenciados à Lixeira. Remova os componentes no painel antes de desinstalar o gerenciador se também quiser retirá-los. Backups e cache de downloads ficam no disco. Pastas antigas podem permanecer se o Windows impedir a remoção ou a operação for interrompida.

## Voz

O Voice e o Hex privado são os binários da distribuição. O build compila uma sonda separada, `VoiceProbe.exe`. A sonda chama os motores do próprio Voice, sintetiza uma frase com Magpie e NanoCodec, reamostra o PCM em memória e verifica palavras reconhecidas pelo Parakeet. Não reproduz som, abre o microfone ou envia mensagens.

O painel usa [NeMo-Speech.cpp v0.4.0 para Windows x64 CUDA](https://github.com/NVIDIA/NeMo-Speech.cpp/releases/tag/v0.4.0), [MagpieTTS](https://huggingface.co/nvidia/magpie_tts_multilingual_357m), [NanoCodec](https://huggingface.co/nvidia/nemo-nano-codec-22khz-1.89kbps-21.5fps) e [Parakeet GGUF](https://huggingface.co/handy-computer/parakeet-tdt-0.6b-v3-gguf). Os hashes e revisões ficam em `src/assets.js`, `src/runtime.json` e `src/models.json`. Os dez membros do tokenizer são extraídos de dois intervalos do .nemo após verificação. Cópias locais são aproveitadas após validação SHA-256. O instalador não incorpora os modelos nem o runtime CUDA.

O diagnóstico usa nvidia-smi, capacidade de computação mínima de 7.5 como filtro conservador e a [faixa de drivers para CUDA 13](https://docs.nvidia.com/deploy/cuda-compatibility/latest/minor-version-compatibility.html). A compatibilidade definitiva depende do ensaio real. Não há fallback de TTS em CPU. Certos caminhos com acentos falham na abertura dos tensores. O painel procura um caminho curto ou uma instalação padrão do NeMo com modelos verificados em caminho ASCII. Nesse caso, mantenha os modelos externos disponíveis. Se nenhuma alternativa servir, o painel informa a limitação.

## Build e testes

Use Windows 11 x64, Node 26 com npm, o compilador x64 do .NET Framework 4.x e os binários reais do repositório, obtidos com Git LFS quando aplicável. Essas ferramentas são necessárias somente para gerar o instalador. No diretório `desktop`, execute os comandos abaixo.

```text
npm ci
npm test
npm run dist
```

O build prepara uma lista permitida de arquivos, verifica os binários fornecidos e gera o instalador NSIS. Também testa o arquivo embutido, compara o ASAR com o código e verifica a arquitetura PE e os hashes dos originais empacotados. A saída final e o SHA-256 ficam na pasta acima de `Genesis-Suite`. A cópia intermediária fica em `desktop/release`. Não há publicação automática.

- `npm run stage` prepara os componentes para `npm start`, `npm run test:ui` e o ensaio de integração.
- `npm run test:integration` usa uma pasta descartável em `work`, o OpenCode Infinite já instalado para identificação, rede para o provisionamento e GPU compatível. A configuração é sintética. A remoção é isolada da Lixeira do usuário. `node tests/integration.js mcp` e `node tests/integration.js voice` separam os ensaios.
- `npm run verify` repete a conferência do pacote. Use o mesmo `ELECTRON_BUILDER_CACHE` utilizado no build, quando definido.
- As pastas geradas `work`, `payload`, `release` e `node_modules` não pertencem ao código-fonte. Não publique capturas, sessões, logs, backups ou ambientes Python.

Antes da publicação pública, confira [os avisos de terceiros](../THIRD_PARTY_NOTICES.md) e [os termos dos modelos](../docs/MODELOS-E-LICENCAS.md). O build entregue não inclui certificado de assinatura de código.
