# Grill 3: Fontes e ingestão

Status: fechado e confirmado (13/12/2026).

## Decisões

18. Fontes internas na versão 1: código, tickets (Jira, Linear) e documentos, sem conversas. (Tickets voltaram na revisão do fim do grill.) Mais um Pesquisador (agente) que busca na web pública o site da empresa, o que ela faz, o mercado, concorrentes e avaliações (ADR 0006).
19. Fonte interna sempre vence a Fonte pública. A pública só preenche lacunas, e o Capítulo diz quando algo veio de fora.
20. Frescor (revisto na Q24): só varredura agendada na versão 1 (por exemplo, a cada hora), sem abrir a Instalação para a internet; o Pesquisador roda toda semana. Webhooks entram depois, como opção, se o frescor virar dor.
21. O Admin escolhe quais repos e espaços de docs entram, e tudo que entra vale para todos os devs (ADR 0007).
22. Times vêm do código (CODEOWNERS e times do GitHub/GitLab); o dev escolhe seu Time no primeiro acesso.
23. O Pesquisador começa pelo nome e site que o Admin informa; pesquisa a empresa, o mercado e os Conceitos internos que não têm explicação nas Fontes.

## Questões levadas para outros grills

- Grill 4: como Fonte pública, Fonte interna, Conceito e Time aparecem no schema, com a origem de cada fato.
- Grill 10: a Instalação só faz chamadas de saída (varredura, Pesquisador, LLM); nada de entrada vindo da internet.
- Grill 13: confirmar quais ferramentas a Monks usa (GitHub ou GitLab, Confluence ou Drive) para escolher os primeiros conectores.
