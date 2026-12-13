# Vídeos são montados a partir de uma Biblioteca de cenas, não de código gerado por LLM

Nós desenhamos uma **Biblioteca de cenas** animadas de alta qualidade (fluxo, tabela, linha do tempo, código destacado, comparação, tela gravada, slide). Para cada **Capítulo**, a LLM só escolhe as **Cenas** e preenche seus dados a partir do **Roteiro**. Assim a qualidade é sempre alta, a **Identidade visual** é aplicada em um só lugar, e o render nunca quebra por código mal escrito.

## Considered Options

- A LLM escreve o código de animação de cada cena: mais variedade, mas qualidade irregular e renders que falham, sem humano para corrigir (ADR 0003).
- Híbrido, com cenas livres revisadas por um revisor visual: fica como evolução natural quando a Biblioteca não der conta.
- Modelo de geração de vídeo por IA: difícil de controlar com precisão, caro e ruim para diagramas e código.

## Consequences

- A Biblioteca de cenas é parte central do produto e precisa de design de verdade.
- Cenas são dados (tipo + conteúdo), então a página interativa pode usar as mesmas Cenas em versão estática ou clicável (ADR 0009).
