import { Composition } from 'remotion';
import { Scene } from '../scenes/Scene.js';
import { Theme, VIDEO, type SceneCompositionProps } from '../schemas.js';

const sample: SceneCompositionProps = {
  scene: {
    type: 'flow',
    data: {
      heading: 'Do media plan ao anúncio no ar',
      steps: [
        { label: 'Media plan', detail: 'o que comprar, onde e quando' },
        { label: 'Trafficking', detail: 'configurar as campanhas' },
        { label: 'Flight no ar', detail: 'o anúncio roda' },
      ],
    },
  },
  theme: Theme.parse({ organization: 'Onboarded' }),
  audioSrc: null,
  durationInFrames: 150,
  section: 'Como aparece no dia a dia',
  checkpointLabel: 'Faz sentido?',
};

/** Uma composição só: cada Cena é renderizada sozinha (decisão 50) e o vídeo é montado depois. */
export const Root = () => (
  <Composition
    id="Scene"
    component={Scene}
    width={VIDEO.width}
    height={VIDEO.height}
    fps={VIDEO.fps}
    durationInFrames={sample.durationInFrames}
    defaultProps={sample}
    calculateMetadata={({ props }) => ({ durationInFrames: props.durationInFrames })}
  />
);
