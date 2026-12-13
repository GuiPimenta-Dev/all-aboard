# Chamadas de LLM via `claude -p`, com a assinatura pessoal do Guilherme

O Onboarded é um projeto pessoal: o Guilherme o instala em cada empresa onde entra, para se onboardar. Por isso todas as chamadas de LLM (Roteiros, Revisores, Pesquisador, triagem, Tours) passam pelo Claude Code em modo headless (`claude -p`, saída em JSON), autenticado com a assinatura dele, e não por uma chave de API.

## Considered Options

- Claude Agent SDK em TypeScript: mesmo motor, mas pensado para produtos com chave de API.
- API da Anthropic direto, com chave da empresa: só faria sentido se o produto fosse instalado e pago por empresas.

## Consequences

- O worker precisa do CLI `claude` instalado e logado na conta dele.
- O adaptador da porta de LLM (ADR 0015) chama `claude -p` como subprocesso; as tarefas tipadas validam o JSON com Zod (Q72).
- O código e os docs da empresa passam pela conta pessoal dele: vale conferir a política de cada empresa antes de instalar.
- Limites de uso da assinatura viram o teto de geração, no lugar do orçamento mensal em dinheiro (Q52).
