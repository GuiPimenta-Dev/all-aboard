# Grill 13: MVP, piloto e roadmap

Status: fechado. Entendimento compartilhado confirmado pelo Guilherme em 13/12/2026.

## Decisões

84. O MVP é tudo o que foi decidido nos grills; nenhum dev do piloto vê o produto antes de estar completo.
85. Ordem interna por marcos, cada um conferido pelo Guilherme:
    - M1: Fontes + Pesquisador + grafo, com MCP para inspecionar.
    - M2: Pedido → Trilha + Roteiro + Revisores, ainda em texto.
    - M3: vídeo (Biblioteca de cenas, narração, render).
    - M4: página interativa, botão perguntar, Tours e idiomas.
86. Conectores do MVP: GitHub, GitLab e Azure DevOps (código e, no Azure, também boards), Jira, Linear e Confluence. Consequência: o login (Q78) também precisa aceitar Azure DevOps (conta Microsoft).
87. Critério do piloto: o Guilherme é o primeiro cliente. Dá certo quando ele, usando o produto sobre o Media Delivery, diz que de fato entendeu. Os Pedidos dele viram os casos de referência das avaliações de LLM (Q65).
88. Depois do MVP: levar a um segundo cliente fora da Monks (prova que é agnóstico) e, guiado pelo que ele pedir, Kubernetes, SSO para não-devs e o feed "o que mudou".

## Pendências antes de codar

- Guilherme: perguntar à Remotion se a licença cobre um produto instalado pelo cliente (Q56). Sem resposta, vamos de Revideo, e a Cena deixa de ser componente React (Q75).
- Estimar o custo por Capítulo (LLM, ElevenLabs, render) no M3, para calibrar o orçamento mensal (Q52).
89. LLM via `claude -p` (subprocesso, JSON) com a assinatura pessoal do Guilherme: projeto pessoal, para ele se onboardar em cada empresa (ADR 0017).
90. Um único usuário, o Guilherme, que é Admin e dev ao mesmo tempo (ADR 0018).
