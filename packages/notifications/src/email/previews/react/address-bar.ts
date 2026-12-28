/**
 * The screen's two choices, in the page's address where there is one.
 *
 * The one module of this screen that names a browser global, and it asks for
 * the thing it needs, never for the platform: React Native has a `window` with
 * no `location` and no `history`, and a server render has no `window`. Both
 * answer `null` here, and the screen keeps the choices in its own state.
 */

/** Which mail is open, and in which language. */
export type PreviewChoice = Partial<Record<'id' | 'locale', string>>;

function addressBar(): Window | null {
  if (typeof window === 'undefined') return null;
  const page: Partial<Window> = window;
  return page.location && page.history ? window : null;
}

/** The choices the address holds, or `null` where there is no address. */
export function readChoice(): PreviewChoice | null {
  const page = addressBar();
  if (page === null) return null;
  const search = new URLSearchParams(page.location.search);
  return { id: search.get('id') ?? undefined, locale: search.get('locale') ?? undefined };
}

/**
 * Patch the query string in place, keeping everything else about the URL.
 *
 * The HASH is carried over deliberately, and it is not defensive coding: a host
 * that routes on `location.hash` — the consumer harness does, and so does any
 * SPA served from a static file — would otherwise be navigated off this screen
 * by its own locale switch, because rebuilding the URL from `pathname` alone
 * silently drops the fragment that says which page this is.
 *
 * `replaceState` rather than `pushState` for the reason the screen exists:
 * browsing twenty messages is one place to come back from, not twenty
 * back-button steps.
 */
export function writeChoice(patch: PreviewChoice): void {
  const page = addressBar();
  if (page === null) return;
  const next = new URLSearchParams(page.location.search);
  for (const [key, value] of Object.entries(patch)) next.set(key, value);
  const { pathname, hash } = page.location;
  page.history.replaceState({}, '', `${pathname}?${next.toString()}${hash}`);
}
