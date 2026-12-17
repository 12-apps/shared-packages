/**
 * The stale-chunk recovery on React Native: the same names as the web build
 * (`./chunk-recovery.ts`), and none of its browser half.
 *
 * The web build exists because a deploy replaces the hashed chunks a tab
 * opened before it still names, and the answer there is one reload onto the
 * current build, guarded in `sessionStorage`. A native bundle has neither half
 * of that: Metro bundles one file, so no chunk can go stale under a running
 * app, and there is no document to reload or address bar to clean. So:
 *
 *  - {@link loadRouteChunk} runs the loader and hands back what it settles
 *    with. A failure is a real failure, and it reaches the caller as the
 *    loader reported it, never swallowed into a reload that cannot happen.
 *  - {@link reloadOntoCurrentBuild} and {@link clearFreshReloadParam} do
 *    nothing: there is no current URL to bust and no parameter to remove.
 *  - `isChunkLoadError` and `FRESH_RELOAD_PARAM` are the web build's own, from
 *    the pure `./chunk-error`, so a shared screen that reads them behaves the
 *    same on both renderers.
 *
 * The same reasoning as `../react/lazy-route.native.ts`, which this module
 * makes true for the root entry: a shared screen imports `@12-apps/app-shell`
 * once and each renderer resolves its own build through the `react-native`
 * export condition. Nothing here reads `window`, storage, history or
 * `location`.
 */
export { FRESH_RELOAD_PARAM, isChunkLoadError } from './chunk-error';

/**
 * No document on native: nothing to reload onto. This is not a restart: a
 * caller that needs the app to restart on native must not rely on this helper.
 */
export function reloadOntoCurrentBuild(): void {}

/** No address bar on native: nothing to take the parameter off. */
export function clearFreshReloadParam(): void {}

/**
 * Runs a chunk loader and settles with it. Same signature as the web build,
 * whose reload path has no meaning in one bundle with no document. `async`, as
 * there, so a loader that throws rather than rejects still yields a rejection.
 */
export async function loadRouteChunk<T>(loader: () => Promise<T>): Promise<T> {
  return loader();
}
