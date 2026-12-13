# Um Capítulo fica desatualizado quando muda um Trecho que ele cita

Cada **Capítulo** é um nó do **Grafo de contexto**, ligado aos **Conceitos** que cobre e aos **Trechos** que seu **Roteiro** cita. Quando a varredura vê um desses Trechos mudar, o Capítulo é marcado como desatualizado, e uma LLM decide se a mudança afeta o que ele ensina antes de mandá-lo refazer. Assim refazemos só o necessário e nunca entregamos um Capítulo que contradiz as Fontes atuais.

## Considered Options

- Refazer a cada mudança, sem triagem: mais simples, mas caro (vídeo) e refaria Capítulos por mudanças irrelevantes, como um typo.
- Ligar só aos Conceitos: perde mudanças que não alteram a descrição do Conceito.
- Validade fixa por tempo: ignora mudanças reais e refaz o que não mudou.

## Consequences

- Todo Roteiro precisa citar Trechos com identificação estável (arquivo e linhas, id do ticket, versão do doc).
- A triagem é mais uma chamada de LLM por Trecho alterado; o custo entra no Grill 9.
- Refazer é por **Cena** (Grill 7, Q50): cada Cena sabe quais Trechos usa, e só as afetadas são refeitas antes de remontar o vídeo.
