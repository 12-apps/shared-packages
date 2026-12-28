/**
 * Compiled, and compiled DOWN: the TV box this package exists for runs Chrome 90,
 * and a host's bundler does not transpile what sits under `node_modules`. The
 * target keeps `?.`, `??` and the class syntax the engine knows, and the source
 * calls no API newer than it (no `Array.prototype.at`, no `structuredClone`).
 * `react` stays external: the host's copy is the one the slot renders with.
 */
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'react/index': 'src/react/index.ts',
    'youtube-url': 'src/youtube-url-entry.ts',
  },
  format: ['esm'],
  target: 'chrome90',
  dts: true,
  splitting: true,
  keepNames: true,
  sourcemap: true,
  clean: false,
});
