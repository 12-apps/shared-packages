/**
 * The last of the compiled-entries conversions, and the one that could not be
 * done first. Node refuses to strip types below `node_modules`, so `exports`
 * pointing at `./src/**.ts` meant no Node host could import this package —
 * and `./hono` exists purely to be mounted in one.
 *
 * The ORDER mattered. This package depends on `@12-apps/rbac`, `@12-apps/onboarding`
 * and `@12-apps/ui`, and while any of those shipped source, compiling this one
 * would only move the failure down a level: our `dist` would import their `.ts`
 * and fail identically. That is the cascade `forms-core` exposed in #226, where
 * compiling `ui` was what finally made the inner defect reachable. All three
 * landed first, deliberately, so this conversion is the end of a chain rather
 * than another red PR.
 *
 * `splitting: true` keeps the shared types, the surface lock and the tool
 * registry a SINGLE module across entries. The registry is compared and mutated
 * by identity, so a private copy per entry would give `./hono` and `./generate`
 * two different registries with one name.
 */
import { defineConfig, type Options } from 'tsup';

const web: Options = {
  entry: {
    'index': 'src/index.ts',
    'react/index': 'src/react/index.ts',
    'oauth/index': 'src/oauth/index.ts',
    'hono/index': 'src/hono/index.ts',
    'coverage-gate/index': 'src/coverage-gate/index.ts',
    'generate/index': 'src/generate/index.ts',
    'manifest/index': 'src/manifest/index.ts',
    'manifest/server': 'src/manifest/server.ts',
    'e2e/index': 'src/e2e/index.ts',
    // COMPILED like everything else here, and for a reason of its own: bddgen
    // loads step files with NODE, which refuses to strip types under
    // `node_modules`. A separate `tsc -p tsconfig.e2e.json` would have built
    // these too — and would have REPLACED this config as the package's build,
    // dropping every entry above it. Same build, one more entry.
    'e2e/steps/journey.steps': 'src/e2e/steps/journey.steps.ts',
},
  format: ['esm'],
  dts: true,
  splitting: true,
  // esbuild renames a class re-exported across chunks (`class _Foo` plus
  // `export { _Foo as Foo }`), and the rename lands on the class's intrinsic
  // `.name`. Any consumer matching on `err.name` — or serialising it into a
  // response — then sees `_Foo`. The backend harness caught exactly that:
  // `expected '_UnknownNotificationTypeError' to be 'UnknownNotificationTypeError'`.
  keepNames: true,
  sourcemap: true,
  // `dist` is removed by the build script before tsup starts.
  clean: false,
};

/**
 * `./react` for a device: the same source, where a `.native.ts` beside a file
 * takes its place. A build of its own, because a bundle keeps no twin to choose
 * from later. Its types are the web's.
 */
const native: Options = {
  entry: { 'react/index': 'src/react/index.ts' },
  outDir: 'dist/native',
  format: ['esm'],
  dts: false,
  splitting: true,
  keepNames: true,
  sourcemap: true,
  clean: false,
  esbuildOptions(options) {
    options.resolveExtensions = ['.native.tsx', '.native.ts', '.tsx', '.ts', '.js', '.json'];
  },
};

export default defineConfig([web, native]);
