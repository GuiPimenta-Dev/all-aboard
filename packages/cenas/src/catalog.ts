import { z } from 'zod';
import { ICONS, SceneData, type SceneType } from './schemas.js';

const DESCRIPTIONS: Record<SceneType, string> = {
  title:
    'Abertura do Capítulo: título grande, com chamada e subtítulo opcionais. Use só na primeira Cena.',
  definition: 'Um termo, seus outros nomes e a definição em destaque. Ideal para "O Conceito".',
  slide: 'Título e de 1 a 5 pontos curtos que aparecem um a um. Para listas de razões ou regras.',
  flow: 'De 2 a 6 passos ligados por setas, montando-se em sequência. Para processos e fluxos de dados.',
  table: 'Tabela de 2 a 4 colunas e até 6 linhas. Para comparar atributos, estados ou campos.',
  timeline: 'Linha do tempo com 2 a 6 eventos. Para ciclos de vida e ordem de acontecimentos.',
  system:
    'Mapa da arquitetura: de 2 a 7 nós (serviço, banco, provedor, pessoa...) em até 3 colunas, cada um com uma ilustração, e de 1 a 6 passos de uma chamada animada entre eles (quem fala com quem, quem autentica em quem, o que viaja). Um passo com from = to é uma ação dentro do próprio nó. Só nomes de serviços, nunca código, arquivo ou função.',
  comparison:
    'Dois lados lado a lado (ex.: certo × errado, A × B). Para erros comuns e conflitos entre Fontes.',
  checkpoint:
    'Pergunta "faz sentido?" no fim de uma parte, com dica opcional (decisão 39). Narração curta.',
};

/** Catálogo da Biblioteca de cenas para o prompt: descrição e esquema JSON de cada tipo. */
const ICON_NOTE = `Ilustrações (campos icon/icons/carry), só destes nomes: ${ICONS.join(', ')}. Use quando ajudarem a entender; são opcionais.\n`;

export const sceneCatalog = (): string =>
  ICON_NOTE +
  (Object.keys(SceneData) as SceneType[])
    .map(
      (t) =>
        `- ${t}: ${DESCRIPTIONS[t]}\n  data: ${JSON.stringify(z.toJSONSchema(SceneData[t], { io: 'input' }))}`,
    )
    .join('\n');
