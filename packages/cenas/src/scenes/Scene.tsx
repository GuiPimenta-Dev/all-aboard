import { Audio } from 'remotion';
import type { SceneCompositionProps } from '../schemas.js';
import {
  CheckpointScene,
  CodeScene,
  ComparisonScene,
  DefinitionScene,
  FlowScene,
  Frame,
  SlideScene,
  TableScene,
  TimelineScene,
  TitleScene,
} from './components.js';

/** Uma Cena: o componente do tipo, dentro da moldura com a Identidade visual, e a narração. */
export const Scene = ({ scene, theme, audioSrc, section }: SceneCompositionProps) => {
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
      case 'code':
        return <CodeScene data={scene.data} theme={theme} />;
      case 'comparison':
        return <ComparisonScene data={scene.data} theme={theme} />;
      case 'checkpoint':
        return <CheckpointScene data={scene.data} theme={theme} />;
    }
  })();
  return (
    <Frame theme={theme} section={section}>
      {body}
      {audioSrc ? <Audio src={audioSrc} /> : null}
    </Frame>
  );
};
