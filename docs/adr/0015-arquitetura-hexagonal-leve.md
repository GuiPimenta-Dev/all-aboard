# Arquitetura hexagonal leve: domínio puro, portas para tudo que é externo

O domínio (Chapter, Trail, Concept, Snippet, Script, Scene...) é código puro, sem depender de banco, LLM ou bibliotecas de vídeo. Tudo que é externo entra por portas (interfaces): LLM, narração, render, gravação de tela, Fontes, banco e fila. Os apps ligam cada porta a um adaptador. Como várias peças ainda podem mudar (Remotion ou Revideo, provedor de LLM, conectores), trocar uma vira trocar um adaptador, e o pipeline pode ser testado sem chamar LLM nem renderizar.

## Considered Options

- Camadas tradicionais (controller, service, repository): mistura regras do domínio com detalhes de infraestrutura.
- DDD completo com agregados e eventos: cerimônia demais para o tamanho do time.
- Módulos por funcionalidade sem camadas: rápido no início, mas acopla o pipeline a fornecedores que já sabemos que podem mudar.
