/**
 * Compiled, and compiled DOWN: a host's screens include old TV browsers, and a
 * host's dev server does not transpile what sits under `node_modules`. The
 * target is Vite 6's default build target (`modules`), so this build asks no
 * more of a browser than a host's own code already does.
 *
 * `destructuring` is declared supported because esbuild counts a Safari 14.0
 * bug as "no destructuring" and cannot lower it; the syntax is left as written.
 *
 * One output file per source module, so a host's bundler can put each part in
 * the chunk that uses it: every relative import stays an import, given the
 * `.js` Node needs. No `keepNames`: nothing reads a function's name, and the
 * calls it adds hold an export nobody imports.
 */
import { defineConfig, type Options } from 'tsup';

const oneFilePerModule: NonNullable<Options['esbuildPlugins']>[number] = {
  name: 'one-file-per-module',
  setup(build) {
    build.onResolve({ filter: /^\.\// }, ({ path, kind }) =>
      kind === 'entry-point' ? undefined : { path: `${path}.js`, external: true },
    );
  },
};

export default defineConfig({
  entry: ['src/*.ts'],
  format: ['esm'],
  target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
  esbuildOptions(options) {
    options.supported = { destructuring: true };
  },
  esbuildPlugins: [oneFilePerModule],
  dts: { entry: 'src/index.ts' },
  sourcemap: true,
  clean: false,
});
