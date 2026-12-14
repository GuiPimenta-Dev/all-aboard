# Vídeos ilustrados, nas cores da empresa, sem código na tela

Os vídeos dos Capítulos usam ilustrações chapadas com animação de mola (estilo "motion design leve"), todas pintadas com a **Identidade visual** da Organização. O vídeo explica negócio, mercado e arquitetura: no máximo nomes de serviços e quem fala com quem, quem autentica em quem e o que viaja entre eles. Código, caminhos de arquivo e nomes de funções não aparecem na tela. Guilherme escolheu este estilo em 14/12/2026, entre três protótipos do mesmo Capítulo (diagramas no estilo 3Blue1Brown, ilustrações e uma mistura dos dois).

## Considered Options

- Diagramas que se desenham e se transformam, no estilo 3Blue1Brown: ótima qualidade, mas ficou atrás das ilustrações na comparação.
- Os cartões do M3 ("caixinhas") com uma Cena de código: simples demais, e mostrar código desvia do negócio.

## Consequences

- Sai a Cena `code`. Entram a `system` (mapa da arquitetura com uma chamada animada passo a passo) e a `demo` (gravação da aplicação real numa janela de navegador, com balões), que depende dos Tours (ADR 0016).
- As ilustrações são uma Biblioteca fechada (`ICONS`): a LLM escolhe pelo nome, e cor e desenho vêm do código.
- Uma marca monocromática ainda funciona, mas fica mais sóbria: as cores de série saem de misturas da cor primária com a de destaque.
