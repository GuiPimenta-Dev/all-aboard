# Grill 4: Modelo do grafo de contexto

Status: fechado e confirmado (13/12/2026).

## Decisões

25. Nível médio. Nós: Conceito, Time, Módulo, PR, Ticket, Documento, Página pública. Cada ligação aponta o Trecho que a prova. Pessoa existe só por dentro, para o grafo de especialistas.
26. Capítulo é nó do grafo, ligado aos Conceitos que cobre e aos Trechos que cita. Trecho mudou → Capítulo desatualizado → LLM decide se a mudança importa antes de refazer (ADR 0008).
27. Um Capítulo explica um Conceito principal. O grafo guarda pré-requisitos entre Conceitos, e é isso que faz um Capítulo chamar outro e ordena a Trilha.
28. Sinônimos: a LLM junta os nomes de um Conceito num só, com um nome principal e os outros guardados; o Capítulo ensina todos os nomes.

## O modelo em uma tela

- **Nós**: Conceito, Time, Módulo, PR, Ticket, Documento, Página pública, Capítulo. Pessoa só por dentro (grafo de especialistas).
- **Ligações principais**: Conceito –pré-requisito→ Conceito; Módulo –implementa→ Conceito; Time –dono de→ Módulo; PR –resolve→ Ticket; PR –altera→ Módulo; Documento/Ticket/Página –explica→ Conceito; Capítulo –cobre→ Conceito; Capítulo –cita→ Trecho.
- **Toda ligação** aponta o Trecho que a prova, com versão estável (arquivo e linhas no commit, id e revisão do ticket, versão do doc).

## Questões levadas para outros grills

- Grill 5: como um Pedido escolhe Conceitos e percorre os pré-requisitos para montar a Trilha.
- Grill 8: o fluxo completo de desatualização (varredura → Trecho mudou → triagem → refazer).
- Grill 9: onde guardar o grafo, os vetores e os Trechos.
