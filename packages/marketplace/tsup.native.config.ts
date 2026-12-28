/**
 * THE NATIVE BUILD of the web half: the same sources into `dist/native/`, with
 * `./platform` read from `platform.native.tsx`. A second pass, because
 * `splitting` shares chunks per build and the two differ in that one file.
 * Declarations are the web build's: both export the same names and types.
 */
import { defineConfig, type Options } from 'tsup';

/** Reads `./platform` from its native twin, and fails the build on a DOM renderer. */
const nativePlatform: NonNullable<Options['esbuildPlugins']>[number] = {
  name: 'marketplace-native-platform',
  setup(build) {
    build.onResolve({ filter: /^\.\/platform$/ }, (args) => build.resolve('./platform.native', { resolveDir: args.resolveDir, kind: args.kind }));
    build.onResolve({ filter: /^(@mui\/|@emotion\/|react-dom$|react-dom\/)/ }, (args) => ({
      errors: [{ text: `@12-apps/marketplace native build: "${args.path}" is web-only.`, detail: { importer: args.importer } }],
    }));
  },
};

export default defineConfig({
  entry: { 'react/index': 'src/react/index.ts', 'manifest/web': 'src/manifest/web.ts' },
  outDir: 'dist/native',
  format: ['esm'],
  platform: 'neutral',
  target: 'es2020',
  dts: false,
  splitting: true,
  keepNames: true,
  sourcemap: true,
  // `tsup.config.ts` writes the same `dist` first.
  clean: false,
  external: ['react', 'react/jsx-runtime', 'react-native', /^@12-apps\/ui(\/.*)?$/],
  esbuildPlugins: [nativePlatform],
});
