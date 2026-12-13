# Um único usuário: o Guilherme

O Onboarded é um projeto pessoal para o Guilherme se onboardar em cada empresa onde entra (ADR 0017). Cada Instalação tem um único usuário, ele, que faz os papéis de Admin e de dev. O resto das decisões dos grills continua valendo.

## O que sai ou muda

- Sem login, papéis nem lista de Admins (Q10, Q11, Q78, Q81): a Instalação roda local, só para ele.
- Permissões (ADR 0007): ele escolhe o que entra como Fonte; não há "visível para todos".
- Orçamento mensal em dinheiro (Q52) vira o limite de uso da assinatura dele; a prioridade continua sendo refazer primeiro o que ele mais usa.
- Uso medido por Capítulo, nunca por pessoa (Q37), e "não avisar quem já viu" (Q53) perdem o sentido.
- Liberar Tours (ADR 0016) e tirar Capítulo do ar (Q83): é ele quem faz.
- Segundo cliente (Q88) vira: usar na próxima empresa em que ele entrar.

## O que fica

- Produto agnóstico de empresa (ADR 0001), uma Organização por Instalação (ADR 0002), o Time dele vindo do CODEOWNERS (Q22), a Trilha de boas-vindas e os Revisores, incluindo o de sensibilidade.
