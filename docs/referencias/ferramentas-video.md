# Ferramentas para o pipeline de vídeo (pesquisa do Grill 7)

Levantado em 13/12/2026. Preços e licenças mudam: conferir antes de decidir no Grill 9.

## Animação por código

| Ferramenta | Licença | Render no servidor | Nota |
|---|---|---|---|
| Remotion | Própria. Grátis até 3 pessoas; empresas pagam. "Automators" (geração automática): US$ 0,01 por render, mínimo US$ 100/mês | Sim, Chromium headless, Node | Mais madura e popular (React). A licença não diz claramente como funciona num produto que o cliente instala (self-hosted): precisaria falar com eles. |
| Revideo | MIT | Sim, API Node `renderVideo()` (precisa de navegador headless e encoder) | Fork do Motion Canvas feito para automação; comunidade bem menor, versão 0.x. |
| Motion Canvas | MIT | Limitado | Feito para animação à mão; menos adequado para geração automática. |
| Manim | MIT | Sim (Python) | Forte em animação matemática; estética menos "produto". |

## Narração (TTS)

- **ElevenLabs** (SaaS): a que o Guilherme já usou. Qualidade alta, mas é serviço externo: com self-hosted, a chave e o contrato seriam da Organização.
- **Abertos e self-hosted com uso comercial**: Kokoro (Apache 2.0, roda até em CPU, sem clonagem), Qwen3-TTS (Apache 2.0), VoxCPM2 (Apache 2.0, 30 línguas, roda em CPU), Chatterbox (MIT, 23 línguas, clona voz, marca d'água). Português precisa ser testado modelo a modelo.
- **Abertos sem uso comercial**: Voxtral (cita português explicitamente), Fish S2, Higgs, Breeze. Não servem para produto.

## Gravação de tela

Playwright (ou similar) consegue roteirizar um navegador e gravar vídeo do produto rodando. Exige um ambiente de teste com login e dados falsos.

## Fontes

- https://www.remotion.dev/docs/license/pricing
- https://www.pkgpulse.com/guides/remotion-vs-motion-canvas-vs-revideo-programmatic-video-2026
- https://pinggy.io/blog/best_open_source_self_hosted_text_to_speech_models/
