# A permissão é decidida na ingestão, não na consulta

O **Admin** escolhe quais repositórios e espaços de documentos entram no **Grafo de contexto**, e tudo que entra pode aparecer para qualquer dev da **Organização**. Como um **Capítulo** é igual para todos, filtrar por pessoa na hora da consulta (como o "Data Shield" do Unblocked) obrigaria a ter Capítulos diferentes por nível de acesso ou a esconder Capítulos inteiros.

## Considered Options

- Permissão por pessoa na consulta, como o Unblocked: mais fina, mas quebra o reaproveitamento de Capítulos.
- Ingerir sozinho só o que todos os devs já podem ver nas Fontes.

## Consequences

- Escolher o que entra é uma decisão sensível do Admin; a tela de Fontes precisa deixar claro que "entrou = todos veem".
- Revogar acesso numa Fonte não basta: o Admin precisa tirá-la da Instalação, e os Capítulos que dependiam dela ficam desatualizados.
