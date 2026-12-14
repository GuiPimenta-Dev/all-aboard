import { z } from 'zod';
import { SceneData, type SceneType } from './schemas.js';

const DESCRIPTIONS: Record<SceneType, string> = {
  title:
    'Abertura do Capítulo: título grande, chamada e subtítulo opcionais, com até 3 ilustrações (`icons`) ligadas ao tema. Use só na primeira Cena.',
  definition:
    'Um termo, seus outros nomes e a definição em destaque, com uma ilustração grande (`icon`). Ideal para "O Conceito".',
  slide:
    'Título e de 1 a 5 pontos curtos que entram um a um, cada um com ilustração opcional. Para listas de razões ou regras.',
  flow: 'De 2 a 6 passos ilustrados ligados por setas, com um envelope percorrendo o caminho. Para processos de negócio.',
  table:
    'Tabela de 2 a 4 colunas e até 6 linhas. Para comparar atributos, estados ou responsabilidades.',
  timeline: 'Estrada com 2 a 6 marcos ilustrados. Para ciclos de vida e ordem de acontecimentos.',
  comparison:
    'Dois lados lado a lado (ex.: certo × errado, antes × depois). Para erros comuns e conflitos entre Fontes.',
  checkpoint:
    'Pergunta "faz sentido?" no fim de uma parte, com dica opcional (decisão 39). Narração curta.',
  system:
    'Mapa da arquitetura: de 2 a 7 componentes (serviços, gateways, provedores externos, bancos, filas, pessoas, apps) ligados entre si. `steps` anima uma chamada, passo a passo, com o que viaja em cada um (pedido, credencial, resposta, dados, dinheiro, chave). Use para mostrar quem fala com quem e quem autentica em quem.',
  demo: 'A aplicação real, gravada num Tour liberado (ADR 0016), dentro de uma janela de navegador, com até 4 balões apontando o que importa. Só existe quando a tela já tem gravação; enquanto os Tours não estão prontos, não use.',
};

/** Catálogo da Biblioteca de cenas para o prompt: descrição e esquema JSON de cada tipo. */
export const sceneCatalog = (): string =>
  (Object.keys(SceneData) as SceneType[])
    .map(
      (t) =>
        `- ${t}: ${DESCRIPTIONS[t]}\n  data: ${JSON.stringify(z.toJSONSchema(SceneData[t], { io: 'input' }))}`,
    )
    .join('\n');
