# Grill 7: Pipeline de vídeo

Status: fechado e confirmado (13/12/2026). Pesquisa em `referencias/ferramentas-video.md`.

## Decisões

43. Biblioteca de cenas feita por nós; a LLM só escolhe as Cenas e preenche os dados a partir do Roteiro (ADR 0010).
44. A Trilha inteira é gerada antes de ser liberada ao dev; ele espera, mas nada falta depois.
45. Durante a geração o dev vê o progresso de cada Capítulo (roteiro, revisão, narração, render), pode sair, e o navegador avisa quando a Trilha fica pronta. Meta a validar: até 5 Capítulos novos em uns 15 minutos.
46. Três Revisores independentes por Roteiro (fidelidade, atualidade/conflitos, didática). Toda afirmação cita um Trecho; sem prova, sai. Até 3 reescritas; o que não passar vira lacuna declarada (ADR 0011).
47. Respostas do botão "perguntar" só saem citando Trechos, e um Revisor de fidelidade confere antes de mostrar.
48. Uma voz por Organização (por idioma), escolhida pelo Admin, como parte da Identidade visual.
49. (Revisto depois: ver ADR 0016, Tours liberados pelo Admin.) Tela real: o Admin aponta um ambiente de teste (endereço, login de teste, dados falsos); um agente navega seguindo a Cena e grava; um Revisor visual confere que nenhum dado sensível aparece.
50. Vídeo montado Cena por Cena; cada Cena sabe quais Trechos usa. Mudou um Trecho, só as Cenas afetadas são refeitas (narração e render) e o vídeo é remontado. Cenas podem ser reaproveitadas entre Capítulos.

76. Tours (ADR 0016): a varredura lista telas e fluxos do produto; o Admin libera quais podem ser gravados, uma vez. Vídeos dessas telas saem sozinhos com o Revisor visual; tela nova ou muito mudada volta para ele.
77. Tours aparecem em dois lugares: um Tour geral na Trilha de boas-vindas, logo depois do produto, e trechos de Tour como Cenas "tela gravada" dentro dos Capítulos de Conceito.

## O pipeline em uma tela

1. **Trilha** aprovada pelo dev.
2. Para cada Capítulo novo: **Roteiro** com Trechos citados.
3. **Revisores** (fidelidade, atualidade, didática); até 3 reescritas.
4. Roteiro → **Cenas** da Biblioteca, preenchidas pela LLM.
5. Por Cena: narração (voz da Organização, idioma do dev), gravação de tela quando houver, render com a Identidade visual.
6. Montagem do vídeo + página interativa das mesmas Cenas.
7. Trilha liberada; o navegador avisa o dev.

## Questões levadas para outros grills

- Grill 8: quase tudo já decidido (ADR 0008 + Q50). Falta: triagem da mudança, refazer só o idioma pedido, limite de custo por dia.
- Grill 9: ferramenta de animação (Remotion tem licença paga e incerta para self-hosted; Revideo é MIT), motor de narração (ElevenLabs ou aberto), custo por Capítulo.
- Grill 12: credenciais do ambiente de teste e o Revisor visual de dados sensíveis.
