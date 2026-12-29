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
  /** Where to land afterwards: a path inside this app, `/` when none was given. */
  readonly callbackUrl: string;
}

/**
 * Open the sign-in outside the app (the system browser), wait for the person
 * to come back, and keep whatever the host's `fetchImpl` sends as the session.
 *
 * It answers `signed-in` only once a session read would find it.
 *
 * It must ALWAYS settle: `cancelled` when the browser closes or the person
 * comes back without finishing, and after a time limit of the host's own.
 * There is no timer here, and until it settles every later tap waits on it.
 */
export type OpenSignIn = (request: SignInRequest) => Promise<SignInOutcome>;

/** No page address: the root path is the only safe place to come back to. */
export const NO_PAGE: PageLocation = { href: "/", origin: "" };

/** Where this page is, or {@link NO_PAGE} where the runtime reports none. */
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
  // With no origin to compare against (an app that is no page, an opaque origin)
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

/**
 * The host's way out and back, one attempt at a time, so two browser tabs
 * never race for one session. A second tap on the same provider joins the
 * first; another provider is refused, since joining would sign the person in
 * with the one they did not choose.
 */
export function hostSignIn(open: OpenSignIn): OpenSignIn {
  let inFlight: { provider?: string; outcome: Promise<SignInOutcome> } | null = null;
  return async (request) => {
    if (inFlight) {
      if (inFlight.provider === request.provider) return inFlight.outcome;
      throw new Error("Another sign-in is still open");
    }
    const outcome = open(request).finally(() => {
      inFlight = null;
    });
    inFlight = { provider: request.provider, outcome };
    return outcome;
  };
}

/**
 * Sign out of an app that clears its own proof of the sign-in, the stored
 * credential and the cookies. The request goes first because it needs them; its
 * failure is dropped because clearing them is what signs this device out. A
 * rejection of `forget` leaves before the re-read, which offline would answer
 * "nobody" with the proof still there. Offline `forget` is the only witness.
 */
export async function signOutOfDevice(
  post: () => Promise<void>,
  forget: () => Promise<void>,
  readSession: () => Promise<unknown>,
): Promise<void> {
  await post().catch(() => undefined);
  await forget();
  if (await readSession()) throw new Error("The sign-out did not complete");
}
