/**
 * Vite's `?url` asset imports, declared for `tsc`.
 *
 * This package is type-checked without Vite's ambient types, so
 * `import url from "…/x.wasm?url"` is unresolvable to the compiler even though
 * the host's bundler resolves it at build time (see `./wasm-decoder`). This is
 * the narrow declaration of what the suffix produces: a string URL.
 */
declare module '*.wasm?url' {
  const url: string;
  export default url;
}
