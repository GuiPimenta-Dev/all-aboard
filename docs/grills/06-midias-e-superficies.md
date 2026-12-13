# Grill 6: Mídias e superfícies

Status: fechado e confirmado (13/12/2026).

## Decisões

33. Um Roteiro, duas Mídias: vídeo animado e narrado (principal, para entender) e página interativa (para consultar: busca, diagramas clicáveis, link para cada Trecho) (ADR 0009).
34. O dev usa um web app da Instalação (Pedido, Trilha, vídeo e página) e o MCP no editor para perguntas rápidas. Sem extensão própria na versão 1.
35. Estilo do vídeo: motion graphics (diagramas e fluxos que se montam, código destacado) + gravações de tela do produto real rodando + slides bem acabados. Bem mais bonitos que os vídeos atuais, com a identidade visual da Organização definida pelo Admin.
36. Identidade visual: o app lê o site da Organização, extrai logo, cores e fontes, mostra uma prévia de Capítulo, e o Admin ajusta.
37. Idioma: cada dev escolhe o seu. O Capítulo é gerado num idioma na primeira vez que alguém pede e reaproveitado por quem pedir o mesmo idioma.
38. Conversar com o Capítulo: um botão "perguntar" pausa o vídeo; a resposta é curta, vem do grafo, cita os Trechos e sabe em que momento do Capítulo o dev está. Dúvida grande vira Pedido. (Em aberto para o Grill 7: se essas respostas também passam pelos Revisores.)
39. Dentro do vídeo: checagens leves no fim de cada parte ("faz sentido?"); se não, atalho para o Capítulo pré-requisito ou para perguntar. Sem quiz.
40. Legendas disponíveis, desligadas por padrão. A página interativa serve de transcrição.
41. Só no computador na versão 1.
42. Uso medido: onde os devs pausam, voltam, abandonam e perguntam, somado por Capítulo e nunca mostrado por pessoa. Alimenta o sinal de qualidade do Capítulo.

## Questões levadas para outros grills

- Grill 7: como gravar a tela do produto real sozinho (login, dados de cliente na tela, ambiente de teste).
- Grill 7: como as animações e a Identidade visual entram no pipeline de render.
- Grill 8: quando um Capítulo desatualiza, refazer só o idioma que alguém pedir de novo, não todos de uma vez.
- Grill 7: se as respostas do botão "perguntar" também passam pelos Revisores, e quão rápido precisam ser.
- Grill 7: o vídeo precisa ser dividido em partes, para as checagens leves e para medir o uso por momento.
