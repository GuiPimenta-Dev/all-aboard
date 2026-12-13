# Grill 1: Visão, público e escopo

Status: fechado e confirmado (13/12/2026)

## Decisões

1. Piloto no time de Media Delivery da Monks, mas o produto serve qualquer Organização (ADR 0001).
2. Onboardado = entende (explica o domínio) e entrega (primeiro PR sabendo para que serve).
3. Self-hosted, uma Organização por Instalação (ADR 0002).
4. Conteúdo da versão 1: domínio, negócio e mapa da aplicação. Setup de máquina e acessos ficam de fora.
5. "Se manter atualizada" = Capítulos se refazem quando as Fontes mudam. Feed "o que mudou" para quem já está no time fica para depois.
6. Capítulos são gerados sob demanda a partir do Pedido de um dev, reaproveitando os existentes; Revisores (agentes LLM rigorosos) conferem a veracidade do Roteiro, sem revisão humana, e a desatualização é vigiada de perto (ADR 0003).
7. Um Capítulo é igual para todos os devs; a personalização está em quais Capítulos entram na Trilha e em que ordem.
8. Medição na versão 1: autoavaliação do dev ("entendi" ou "ainda confuso") por Capítulo. Nada testa o "entende" da definição de Onboardado ainda.
8b. Qualidade do Capítulo (revisão do fim do Grill 3): cada Capítulo acumula a taxa de "ainda confuso" e quantas vezes os Revisores reprovaram trechos dele. Capítulo acima do limite é refeito. Não muda nada para o dev.
9. "Ainda confuso": o app pergunta o que ficou confuso, e a resposta vira um novo Pedido que acrescenta Capítulos à Trilha; o Capítulo original não muda.
10. Dois papéis: Admin (instala, conecta Fontes, configura chaves) e dev (faz Pedidos e assiste). No piloto o Admin é o Guilherme.
11. Qualquer dev da Organização pode fazer um Pedido; o recém-contratado é o caso principal.

## Questões levadas para outros grills

- Grill 5: como um Pedido vira uma Trilha (quais Capítulos, em que ordem, o que reaproveitar).
- Grill 7 e 8: como os Revisores trabalham e como a desatualização é vigiada.
- Grill 9: chaves e provedores (LLM, narração) são da Organização, por ser self-hosted.
- Grill 12: um Capítulo é igual para todos, mas as Fontes têm permissões por pessoa. Se um Capítulo usa um canal privado do Slack, ele vaza para quem não tinha acesso. Precisa de regra.
- Sem teste de compreensão na versão 1: nada verifica o "entende" da definição de Onboardado.
