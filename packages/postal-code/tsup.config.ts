/**
 * Every entry ships COMPILED: `./server` is mounted in a Node process, and
 * Node refuses to strip types below `node_modules`. `splitting: true` keeps
 * the engine's modules one copy across entries. `react`, `react-dom` and
 * `@12-apps/ui` stay external (a dependency or a peer), so the host's copy is
 * the one the field renders with.
 */
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'server/index': 'src/server/index.ts',
    'manifest/index': 'src/manifest/index.ts',
    'manifest/server': 'src/manifest/server.ts',
    'manifest/web': 'src/manifest/web.ts',
    'react/index': 'src/react/index.ts',
    'react/storefront': 'src/react/storefront.tsx',
  },
  format: ['esm'],
  dts: true,
  splitting: true,
  keepNames: true,
  sourcemap: true,
  clean: false,
});
