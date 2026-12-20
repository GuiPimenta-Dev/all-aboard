import { Audio } from 'remotion';
import type { SceneCompositionProps } from '../schemas.js';
import {
  CheckpointScene,
  ComparisonScene,
  DefinitionScene,
  FlowScene,
  Frame,
  SlideScene,
  TableScene,
  TimelineScene,
  TitleScene,
} from './components.js';
import { SystemScene } from './system.js';

/** Uma Cena: o componente do tipo, dentro da moldura com a Identidade visual, e a narração. */
export const Scene = ({
  scene,
  theme,
  audioSrc,
  section,
  checkpointLabel,
}: SceneCompositionProps) => {
  const body = (() => {
    switch (scene.type) {
      case 'title':
        return <TitleScene data={scene.data} theme={theme} />;
      case 'definition':
        return <DefinitionScene data={scene.data} theme={theme} />;
      case 'slide':
        return <SlideScene data={scene.data} theme={theme} />;
      case 'flow':
        return <FlowScene data={scene.data} theme={theme} />;
      case 'table':
        return <TableScene data={scene.data} theme={theme} />;
      case 'timeline':
        return <TimelineScene data={scene.data} theme={theme} />;
      case 'system':
        return <SystemScene data={scene.data} theme={theme} />;
      case 'comparison':
        return <ComparisonScene data={scene.data} theme={theme} />;
      case 'checkpoint':
        return <CheckpointScene data={scene.data} theme={theme} label={checkpointLabel} />;
    }
  })();
  return (
    <Frame theme={theme} section={section}>
      {body}
      {audioSrc ? <Audio src={audioSrc} /> : null}
    </Frame>
  );
};
