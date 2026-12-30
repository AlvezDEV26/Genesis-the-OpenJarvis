# Modelos e licenças (Gênesis Voice)

## Incluído neste pacote

- **Parakeet TDT 0.6B v3 (GGUF Q8_0)** — modelo ASR usado pelo motor Hex embutido.
  - Arquivos: `Genesis-Voice/bin/engine/models/parakeet-tdt-0.6b-v3-Q8_0.gguf` e `.verified.json`.
  - Origem/aviso: NVIDIA Parakeet TDT 0.6B v3, convertido/quantizado para GGUF por handy-computer (conforme THIRD_PARTY_NOTICES do Hex).
  - Licença do modelo upstream: CC-BY-4.0 (verificar termos antes de redistribuir publicamente).
  - URL de referência: https://huggingface.co/handy-computer/parakeet-tdt-0.6b-v3-gguf

## NÃO incluído (precisa obter/instalar separadamente)

O Gênesis Voice depende do **NeMoSpeech** local para TTS Magpie + NanoCodec. Estes componentes **não foram copiados para o pacote** por tamanho e para evitar redistribuição sem validação completa de licença de cada artefato/binário.

### Runtime NeMoSpeech (binários/DLLs)
- Esperado em: `%USERPROFILE%\AppData\Local\Programs\NeMoSpeech\bin` (ou caminho configurado em `settings.json` > `NemoBin`).
- Necessário: `nemo_speech_tts.dll` e dependências (ggml/llama DLLs, CUDA/cuBLAS conforme build, runtimes MSVC). O build local observado era `NeMo-Speech.cpp 0.4.0 windows x86_64 cuda`.
- Licenças/notices locais do runtime (copiadas para referência): `Genesis-Voice/licenses/nemo-speech/`.
- Verifique também os termos NVIDIA CUDA/cuBLAS/EULA redistribuídos antes de publicar.

### Modelos TTS (NVIDIA)
Baixar/instalar nos caminhos esperados por `Models` (padrão: `%USERPROFILE%\AppData\Local\NeMoSpeech\models\nvidia`):

1. **magpie_tts_multilingual_357m** (v2607, F16 GGUF)
   - `magpie_tts_multilingual_357m.v2607.f16.gguf` + `.verified`
   - `tokenizer/` completo (model_config.yaml, dicionários pt-BR/es/de/en/hi/ipa, speakers json)
   - Fonte observada: Hugging Face `nvidia/magpie_tts_multilingual_357m` (revisão local observada: 19806879...)
   - Licença upstream: NVIDIA Open Model License (conforme model-index NeMoSpeech). **Confirmar licença/termos antes de redistribuir.**

2. **nemo-nano-codec-22khz-1.89kbps-21.5fps** (decoder F16 GGUF)
   - `nemo_nano_codec_22khz_1.89kbps_21.5fps.decoder.f16.gguf` + `.verified`
   - Fonte observada: Hugging Face `nvidia/nemo-nano-codec-22khz-1.89kbps-21.5fps` (revisão local observada: fc00890...)
   - Licença upstream: NVIDIA Open Model License (conforme model-index NeMoSpeech). **Confirmar licença/termos antes de redistribuir.**

## Requisito de hardware/runtime para TTS

O código atual do Gênesis Voice carrega Magpie com backend **CUDA** (`transformer/sampling=2`). Portanto, além dos modelos, a máquina precisa de:
- GPU NVIDIA compatível;
- driver NVIDIA adequado;
- DLLs CUDA/cuBLAS compatíveis com o NeMoSpeech instalado.

Sem isso, o reconhecimento (Parakeet/Hex) pode funcionar, mas a fala (Magpie) pode falhar.

## Checklist antes de distribuir publicamente

- [ ] Confirmar licença de redistribuição do Parakeet GGUF/artefatos.
- [ ] Confirmar licença de redistribuição dos modelos NVIDIA Magpie/NanoCodec.
- [ ] Confirmar redistribuição de DLLs CUDA/cuBLAS/MSVC incluídas no NeMoSpeech.
- [ ] Incluir notices/licenças de todos os componentes redistribuídos.
- [ ] Não incluir `session.json`, configs pessoais, logs, caches ou credenciais.
