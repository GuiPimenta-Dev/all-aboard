# Três Revisores independentes conferem cada Roteiro; o que não tem prova sai

Sem revisão humana (ADR 0003), a veracidade depende de regras rígidas: toda afirmação de um **Roteiro** cita ao menos um **Trecho**, e três **Revisores** independentes conferem com papéis diferentes. Fidelidade: o Trecho diz mesmo isso? Atualidade e conflitos: há Fonte mais recente ou mais forte que contradiz? Didática: o Roteiro segue a estrutura e ensina o Conceito? Afirmação sem prova sai. Roteiro reprovado é reescrito até 3 vezes, e o que não passar vira lacuna declarada no Capítulo.

## Considered Options

- Um Revisor só: mais barato, mas um único modelo tende a aprovar o próprio viés.
- Vários Revisores iguais votando: redundância sem especialização.
- Revisor extra do vídeo final: fica para depois, se cenas e narração começarem a divergir do Roteiro.

## Consequences

- Cada Capítulo novo custa pelo menos quatro chamadas de LLM além da escrita (Grill 9).
- As reprovações de cada Capítulo alimentam o sinal de qualidade (decisão 8b do Grill 1).
- Revisor de sensibilidade (Grill 12, Q82): barra Roteiro com dados pessoais (e-mails, telefones, nomes de pessoas). Nomes de empresas clientes são permitidos.
