# Tours do produto: varredura da aplicação real, liberada pelo Admin

Além dos Capítulos de **Conceito**, existem **Tours**: Capítulos que mostram a aplicação como ela está hoje, gravada rodando. Um agente faz uma varredura do produto no ambiente de teste, descobre telas e fluxos, e avisa o **Admin**, que libera o que pode virar vídeo antes de qualquer dev ver. É a única exceção à geração sem humanos (ADR 0003), porque a tela real pode mostrar dados e partes do produto que não deveriam circular.

## Considered Options

- Gravação 100% automática com um Revisor visual (decisão 49 do Grill 7): sem humano, mas a tela real é o lugar onde um vazamento é mais provável.
- Recriar as telas como maquetes animadas: seguro, mas não mostra o produto "como está hoje".

## Consequences

- A varredura roda periodicamente; quando uma tela muda, o Tour fica desatualizado como qualquer Capítulo (ADR 0008).
- O Admin libera telas e fluxos uma vez (Q76). Vídeos dessas telas saem sozinhos, com o Revisor visual; tela nova ou muito mudada volta para ele.
