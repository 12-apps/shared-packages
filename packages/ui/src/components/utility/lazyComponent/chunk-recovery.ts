/**
 * The stale-chunk recovery `lazyComponent` runs on the web: the SAME contract
 * as `lazyRoute`'s `loadRouteChunk` (`@12-apps/app-shell`, `core/chunk-recovery`),
 * mirrored here because `@12-apps/app-shell` depends on this package, so this
 * package cannot import it back (FUT-7026).
 *
 * A deploy replaces a host's hashed chunks, so a tab served before it asks for
 * a file that is gone, and `import()` rejects. The answer is ONE reload onto
 * the current build: the address gets a cache-busting `_fresh` parameter and is
 * `replace`d, so no cache between the tab and the server can answer with the
 * old document that names the dead chunk. A second failure inside the guard
 * window is a broken build, not a deploy, and is rethrown for the nearest error
 * boundary. Any other error (a module that throws, a missing export) is
 * rethrown at once: a reload cannot fix it.
 *
 * The guard key, the window and the parameter are `lazyRoute`'s own, so a tab
 * that mixes both seams spends ONE reload between them, never two, and the
 * host's shell (`createWebAppShell`) takes the parameter back off at boot.
 */

/** sessionStorage key holding when the last recovery reload happened (`lazyRoute`'s). */
const RELOAD_GUARD_KEY = 'spa:chunk-reload-at';

/** How long one recovery reload suppresses the next (`lazyRoute`'s window). */
const RELOAD_GUARD_MS = 15_000;

/** The query parameter a recovery reload puts on the address (`lazyRoute`'s). */
export const FRESH_RELOAD_PARAM = '_fresh';

/**
 * Chrome/Firefox ("Failed to fetch dynamically imported module"), Safari
 * ("Importing a module script failed"), Vite's CSS preloader and the MIME-type
 * rejection a history fallback produces: the message is all there is to go on.
 */
const CHUNK_ERROR_PATTERN =
  /dynamically imported module|importing a module script failed|unable to preload|module script|mime type/i;

/** Whether a rejected `import()` looks like a stale or unreachable chunk. */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'ChunkLoadError') return true;
  const message = error instanceof Error ? error.message : String(error);
  return CHUNK_ERROR_PATTERN.test(message);
}

/** Loads the current address again from the network, as the same history entry. */
function reloadOntoCurrentBuild(): void {
  const url = new URL(window.location.href);
  url.searchParams.set(FRESH_RELOAD_PARAM, Date.now().toString(36));
  window.location.replace(url.href);
}

/** True when a recovery reload already happened inside the guard window. */
function reloadedRecently(): boolean {
  try {
    const at = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < RELOAD_GUARD_MS;
  } catch {
    // No storage (private mode, blocked cookies): fail closed, a reload loop is the worse bug.
    return true;
  }
}

/** Records this reload so the next chunk failure does not loop. */
function markReloaded(): void {
  try {
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // Ignored: `reloadedRecently` fails closed when storage is unavailable.
  }
}

/**
 * Runs a chunk loader, reloading the page once if the chunk cannot be fetched.
 * On the reload path the promise never settles: the document is being
 * replaced, and a suspended caller keeps its Suspense fallback on screen
 * instead of flashing an error nobody has time to read.
 */
export async function loadChunk<T>(loader: () => Promise<T>): Promise<T> {
  try {
    return await loader();
  } catch (error) {
    if (!isChunkLoadError(error) || reloadedRecently()) throw error;
    markReloaded();
    reloadOntoCurrentBuild();
    return new Promise<T>(() => {});
  }
}
