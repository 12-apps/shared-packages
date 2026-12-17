/**
 * Every entry ships COMPILED: `./server` is mounted in a Node process, and
 * Node refuses to strip types below `node_modules`. `splitting: true` keeps
 * the engine's modules one copy across entries.
 */
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'server/index': 'src/server/index.ts',
    'manifest/index': 'src/manifest/index.ts',
    'manifest/server': 'src/manifest/server.ts',
  },
  format: ['esm'],
  dts: true,
  splitting: true,
  keepNames: true,
  sourcemap: true,
  clean: false,
});
