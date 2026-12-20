import { Config } from '@remotion/cli/config';

// Para o `pnpm studio` e o CLI: o código usa imports ".js" (NodeNext), como em render.ts.
Config.overrideWebpackConfig((c) => ({
  ...c,
  resolve: { ...c.resolve, extensionAlias: { '.js': ['.tsx', '.ts', '.js'] } },
}));
