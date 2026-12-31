# Verificação do AI Gênesis 1.0.0 em 31/12/2026

O ensaio usou Windows 11 x64, RTX 3050 de 8 GB e driver 621.47. O OpenCode Infinite identificado foi o 2.66.1. Os testes de gravação, troca de modo e remoção usaram somente arquivos descartáveis.

| Verificação | Estado | Evidência |
| --- | --- | --- |
| Build e inspeção do NSIS | Aprovado | O build produziu o instalador. A verificação extraiu o pacote, confirmou PE x64, comparou fontes do ASAR e conferiu os originais de OpenCode, Voice, Hex, MCP e Genesis-Mode. |
| Testes automatizados | Aprovado | 16 testes em `tests/system.test.js`, incluindo JSONC com BOM, comentários e vírgulas finais, backup, gravação concorrente, alternância de modo, integridade, retomada e serviço local simulado. |
| Janela Electron | Aprovado | Quatro telas renderizadas em janela oculta. Diagnóstico e permissões conferidos visualmente. A janela de teste bloqueia operações de instalação. |
| MCP isolado | Aprovado | uv privado, Python 3.15.3, ambiente virtual, instalação do lock, pip check, protocolo 2026-07-28 e catálogo com dez ferramentas via STDIO. Registro em configuração sintética, SAFE confirmado, novo teste, versão atual reconhecida e remoção. |
| Voice isolado | Aprovado | Binários e modelos verificados reaproveitados localmente. Síntese real em CUDA e reconhecimento em memória passaram na instalação, no reparo e no reteste. Um ajuste personalizado foi preservado. Remoção isolada aprovada. |
| Fontes remotas | Aprovado | Download e SHA-256 do uv e dos intervalos do tokenizer. Dez membros conferidos. Tamanhos remotos dos três modelos e índice ZIP com 23 arquivos de runtime conferidos. |
| Conexão na instância real do OpenCode | Bloqueado | O serviço registrado não estava ativo para confirmar o estado via API. O teste de catálogo direto não comprova que o OpenCode carregou a configuração. |
| Instalação em Windows limpo pelo assistente NSIS | Não executado | Não foi instalado software na máquina do usuário. A abertura do assistente original do OpenCode, os atalhos, a Lixeira real e a troca entre versões diferentes não foram exercitados. |
| Download completo do runtime e dos modelos grandes | Não executado | Já havia cópias locais com hashes correspondentes. Não foram baixadas novamente. |
| Microfone, reprodução audível, conversa real, ferramentas do MCP e provedor | Não executado | Nenhum envio, controle do computador ou uso de API paga. |

O primeiro ensaio expôs limitações de vírgulas finais no PowerShell 5.1 e de comprimento de caminho ao construir PyRect. Os testes passaram após mascarar vírgulas apenas no estágio temporário e encurtar o cache de construção. O NeMo também falhou ao abrir modelos em caminho com acentos. A execução bem-sucedida usou um caminho ASCII com artefatos locais verificados. A restrição pode afetar perfis sem um caminho compatível.

O arquivo de hash acompanha o instalador em `Dist`. A assinatura Authenticode não foi realizada. Não houve publicação, commit ou push.
