import { defineConfig, type Options } from 'tsup';

const mainConfig: Options = {
  entry: { main: 'src/main.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  shims: true,
  banner: { js: '#!/usr/bin/env node' },
};

const libConfig: Options = {
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  target: 'node20',
  platform: 'node',
  dts: true,
  sourcemap: true,
  clean: false,
  splitting: false,
  shims: true,
};

export default [mainConfig, libConfig];