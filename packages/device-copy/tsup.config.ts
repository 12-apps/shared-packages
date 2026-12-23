/**
 * Compiled, and compiled DOWN: a host's screens include old TV browsers, and a
 * host's dev server does not transpile what sits under `node_modules`. The
 * target is Vite 6's default build target (`modules`), so this build asks no
 * more of a browser than a host's own code already does.
 *
 * `destructuring` is declared supported because esbuild counts a Safari 14.0
 * bug as "no destructuring" and cannot lower it; the syntax is left as written.
 */
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts' },
  format: ['esm'],
  target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
  esbuildOptions(options) {
    options.supported = { destructuring: true };
  },
  dts: true,
  keepNames: true,
  sourcemap: true,
  clean: false,
});
