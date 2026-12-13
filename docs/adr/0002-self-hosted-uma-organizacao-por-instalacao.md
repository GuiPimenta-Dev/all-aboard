# Self-hosted: cada Organização roda sua própria Instalação

O Onboarded roda na infraestrutura da própria **Organização**, com uma **Organização** por **Instalação**. Código, conversas e documentos de uma empresa como a PayPal não saem da casa dela, e o isolamento entre empresas vem da separação física em vez de regras dentro do sistema.

## Considered Options

- SaaS multi-empresa hospedado por nós (como o Unblocked): mais fácil de vender e atualizar, mas exige SOC 2 e isolamento lógico forte desde cedo.
- Hospedado por nós com instância dedicada por empresa.

## Consequences

- O produto precisa ser fácil de instalar e atualizar sem nossa ajuda (Grills 10 e 11).
- Provedores externos (LLM, narração, render) usam chaves e contratos da própria Organização, e talvez precisem de alternativa local (Grill 9).
- O código não precisa de multi-tenant.
