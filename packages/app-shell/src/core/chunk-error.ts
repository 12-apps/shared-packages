/**
 * The pure half of the stale-chunk recovery: what a recovery reload puts on
 * the address, and how a chunk failure is told apart from any other.
 *
 * Nothing here reads `window`, storage or history, which is why it is its own
 * module: the web recovery (`./chunk-recovery.ts`) and its native build
 * (`./chunk-recovery.native.ts`) both export these, and the native build must
 * not reach the web module to get them.
 */

/**
 * The query parameter a recovery reload puts on the address.
 *
 * Its VALUE is what does the work: a URL no cache has seen cannot be answered
 * from one, whichever layer was holding the old document — a proxy, a CDN, the
 * browser's heuristic cache for a response that carried no validator, a service
 * worker's offline copy. Busting the URL clears every one of them at once, which
 * is the point: the layer that served the stale document is not observable from
 * the tab, so a fix aimed at one of them would be a guess.
 *
 * {@link clearFreshReloadParam} (`./chunk-recovery.ts`) takes it back off once
 * the new build is running, so it is never bookmarked, shared or read as a
 * real filter.
 */
export const FRESH_RELOAD_PARAM = '_fresh';

/**
 * Browsers disagree on the wording, and the failure arrives as a plain `Error`
 * rather than a typed one, so the message is all there is to go on. Covers
 * Chrome/Firefox ("Failed to fetch dynamically imported module"), Safari
 * ("Importing a module script failed"), Vite's CSS preloader, and the
 * MIME-type rejection the history fallback produces.
 */
const CHUNK_ERROR_PATTERN =
  /dynamically imported module|importing a module script failed|unable to preload|module script|mime type/i;

/** Whether a rejected `import()` looks like a stale/unreachable chunk. */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'ChunkLoadError') return true;
  const message = error instanceof Error ? error.message : String(error);
  return CHUNK_ERROR_PATTERN.test(message);
}
