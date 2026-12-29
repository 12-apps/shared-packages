/**
 * Leaving for a provider's sign-in and coming back.
 *
 * A browser does it with a form POST that navigates the page. An app on a
 * phone has no page to navigate: the HOST opens the system browser and brings
 * the answer back, through {@link OpenSignIn}.
 */

/** The page's address, as the callback rule reads it. */
export interface PageLocation {
  readonly href: string;
  readonly origin: string;
}

/** How a sign-in the host opened ended. */
export type SignInOutcome = "signed-in" | "cancelled" | "failed";

/** What the host is asked to open. */
export interface SignInRequest {
  /** The provider the person chose; absent for the host's own chooser. */
  readonly provider?: string;
  /** Where to land afterwards, already restricted to this app. */
  readonly callbackUrl: string;
}

/**
 * Open the sign-in outside the app (the system browser), wait for the person
 * to come back, and keep whatever the host's `fetchImpl` sends as the session.
 *
 * It answers `signed-in` only once a session read would find it.
 */
export type OpenSignIn = (request: SignInRequest) => Promise<SignInOutcome>;

/** No page address: the root path is the only safe place to come back to. */
const NO_PAGE: PageLocation = { href: "/", origin: "" };

/** Where this page is, or {@link NO_PAGE} on a device, which has none. */
export function pageLocation(): PageLocation {
  return (globalThis as { location?: PageLocation }).location ?? NO_PAGE;
}

/** Whether `raw` is written as a destination: a path, or an absolute URL here. */
function hasDestinationShape(raw: string, origin: string): boolean {
  // A tab, a newline or a backslash turns "/…" into another origin once the
  // browser parses it (`/\t/evil.example` is `https://evil.example/`), so
  // none of them is ever part of a destination.
  // eslint-disable-next-line no-control-regex -- refusing control characters is the point
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return false;
  // Only a path or an absolute URL is a destination: Auth.js's redirect
  // callback takes nothing else, and `foo` or `?a=1` would reach it as given.
  return raw.startsWith("/") || raw === origin || raw.startsWith(`${origin}/`);
}

/** Whether a well-shaped destination stays on `origin`. */
function staysOnOrigin(raw: string, origin: string): boolean {
  // With no origin to compare against (an app on a phone has no page address)
  // only a plain path is ours. Judged by its text: `//host` is refused here
  // because a device's `URL` is not a browser's and may read it as a path.
  if (!origin || origin === "null") return raw.startsWith("/") && !raw.startsWith("//");
  // Resolved against the ORIGIN, not `href`: callers pass a bare path as the
  // fallback `href`, which is no base at all.
  try {
    return new URL(raw, origin).origin === new URL(origin).origin;
  } catch {
    return false;
  }
}

/**
 * Restrict a callback URL to same-origin targets (open-redirect defence).
 *
 * Judged by where the browser would actually go: `//host`, `/\\host` and a
 * path hiding a tab or newline all resolve to another origin, and are
 * rejected rather than treated as paths.
 */
export function sameOriginCallbackUrl(
  raw: string | undefined,
  location: PageLocation,
): string {
  const { href, origin } = location;
  if (!raw || !hasDestinationShape(raw, origin)) return href;
  return staysOnOrigin(raw, origin) ? raw : href;
}

/**
 * Submit the hidden sign-in form, which is what makes the browser follow the
 * 302 to the provider as a top-level navigation.
 */
export function submitSignInForm(action: string, fields: Record<string, string>): void {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
