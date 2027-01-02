/**
 * Every entry ships COMPILED, for the reason app-shell (12-18), ui (12-51) and
 * forms-core established: Node refuses to strip types below `node_modules`, so
 * `exports` pointing at `./src/**.ts` means a Node host cannot import this
 * package at all (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`).
 *
 * `./server` and `./hono` exist precisely to be mounted in a Node process, so
 * this was not a latent risk for them — it was a guarantee of failure, hidden
 * only because nothing in this repository is that consumer: pnpm links a
 * workspace sibling whose realpath falls outside `node_modules` where stripping
 * IS allowed, Vitest transforms the specs, a bundler compiles the SPAs, and a
 * type-check never executes.
 *
 * `splitting: true` is load-bearing rather than a size optimisation. These
 * entries share `src/types.ts` and the wire schemas under it, and values from
 * them cross the boundary between `.` and `./server`. Without splitting each
 * entry inlines a private copy, and anything compared by identity across that
 * line stops matching itself. With it, rollup emits the shared module once and
 * every entry imports the same chunk — structural rather than a convention.
 *
 * Dependencies and peers are externalised by tsup already, which is what keeps
 * `@12-apps/ui` and `react` single copies rather than bundled second ones.
 */
import { resolve } from 'node:path';

import { defineConfig, type Options } from 'tsup';

const entry = {
  'index': 'src/index.ts',
  'email/index': 'src/email/index.ts',
  'email/locales': 'src/email/locales.ts',
  'email/previews/index': 'src/email/previews/index.ts',
  'email/previews/hono': 'src/email/previews/hono.ts',
  'email/previews/react/index': 'src/email/previews/react/index.tsx',
  'server/index': 'src/server/index.ts',
  'hono/index': 'src/hono/index.ts',
  'react/index': 'src/react/index.ts',
  'react/device': 'src/react/device.ts',
  'web-push/index': 'src/web-push/index.ts',
  'attention/index': 'src/attention/index.ts',
  'attention/react/index': 'src/attention/react/index.ts',
  'toast/index': 'src/toast/index.ts',
  'toast/react/index': 'src/toast/react/index.ts',
  'toast/react/index.native': 'src/toast/react/index.native.ts',
  'manifest/index': 'src/manifest/index.ts',
  'manifest/server': 'src/manifest/server.ts',
  'manifest/web': 'src/manifest/web.ts',
  'manifest/device': 'src/manifest/device.ts',
};

/** The attention button on a device, built by a pass of its own: see below. */
const ATTENTION_ON_A_DEVICE = { 'attention/react/index.native': 'src/attention/react/index.native.ts' };

const shared = defineConfig({
  entry,
  format: ['esm'],
  // The declarations of both passes: what the device's entry exports is typed once.
  dts: { entry: { ...entry, ...ATTENTION_ON_A_DEVICE } },
  splitting: true,
  // esbuild renames a class re-exported across chunks (`class _Foo` plus
  // `export { _Foo as Foo }`), and the rename lands on the class's intrinsic
  // `.name`. Any consumer matching on `err.name` — or serialising it into a
  // response — then sees `_Foo`. The backend harness caught exactly that:
  // `expected '_UnknownNotificationTypeError' to be 'UnknownNotificationTypeError'`.
  keepNames: true,
  sourcemap: true,
  // The build script removes `dist` before tsup starts — an entry owning
  // `clean` races its siblings.
  clean: false,
});

const CORE = resolve(__dirname, 'src/attention/core.ts');

/** The queue stays the one module of `./attention`, so an error thrown here is the class a host compares with. */
const oneCore: NonNullable<Options['esbuildPlugins']>[number] = {
  name: 'notifications-one-attention-core',
  setup(build) {
    build.onResolve({ filter: /\/core$/ }, ({ path, resolveDir }) =>
      `${resolve(resolveDir, path)}.ts` === CORE ? { path: '../index.js', external: true } : null,
    );
  },
};

/**
 * The attention button draws one set of files everywhere, and what it asks of the device (sound, vibration, the
 * kept settings) has a `.native.ts` twin beside the browser's file. Metro cannot choose between two files that a
 * bundle has already joined, so this pass takes the twins itself.
 */
const attentionOnADevice = defineConfig({
  entry: ATTENTION_ON_A_DEVICE,
  format: ['esm'],
  platform: 'neutral',
  dts: false,
  splitting: false,
  keepNames: true,
  sourcemap: true,
  clean: false,
  external: ['react-native'],
  esbuildPlugins: [oneCore],
  esbuildOptions(options) {
    options.resolveExtensions = ['.native.ts', '.tsx', '.ts'];
  },
});

export default [shared, attentionOnADevice];
