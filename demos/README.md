# Demos

Vídeos de referência gerados durante o projeto. Não fazem parte do build (ficam fora do workspace pnpm, do lint e do Prettier).

| Arquivo | O que é |
| --- | --- |
| `demo-cenas-m3.mp4` | As Cenas do M3 ("caixinhas"): título, definição, fluxo, tabela etc. |
| `estilos/A-diagramas.mp4` | Protótipo A: diagramas que se desenham e se transformam, estilo 3Blue1Brown |
| `estilos/B-ilustracoes.mp4` | Protótipo B: ilustrações chapadas com animação de mola (o escolhido, ADR 0021) |
| `estilos/C-mistura.mp4` | Protótipo C: mistura de A e B |
| `estilos/exemplo-capitulo-asimov-monks.mp4` | Exemplo de Capítulo completo no estilo escolhido (asimov, wrapper de tokens de LLM) |

Os três protótipos contam o mesmo Capítulo (o asimov entre os serviços e os provedores de LLM), para comparar só o estilo.

## Renderizar os protótipos de novo

O fonte dos protótipos A, B e C está em `estilos/fonte` (Remotion 4, projeto isolado):

```bash
cd demos/estilos/fonte
npm install
npx remotion studio Root.tsx                       # abre o Studio para ver e mexer
npx remotion render Root.tsx B-ilustracoes out.mp4 # ou A-diagramas, C-mistura
```

Precisa de Node 22 e ffmpeg; a Remotion baixa o Chrome dela na primeira renderização.
