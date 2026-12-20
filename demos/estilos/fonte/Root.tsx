import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {DUR, FPS, H, W} from './common';
import {Diagram} from './Diagram';
import {Motion} from './Motion';

const A = () => <Diagram mixed={false} />;
const C = () => <Diagram mixed />;
const Root = () => (
  <>
    <Composition id="A-diagramas" component={A} durationInFrames={DUR} fps={FPS} width={W} height={H} />
    <Composition id="B-ilustracoes" component={Motion} durationInFrames={DUR} fps={FPS} width={W} height={H} />
    <Composition id="C-mistura" component={C} durationInFrames={DUR} fps={FPS} width={W} height={H} />
  </>
);
registerRoot(Root);
