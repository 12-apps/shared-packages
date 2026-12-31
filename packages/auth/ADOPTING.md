# Adopting @12-apps/auth

Three halves, one factory each, one config object each.

```ts
// backend
const { handlers, auth, isAdmin } = createApiAuth({ signInGate, sessionAdmin });

// backend, e-mail + password (opt-in)
const credentials = createEmailCredentials({ store, mailer, settings, appUrl });

// frontend
const { SessionProvider, useSession } = createWebAuth();
```

## 2.26 — the confirmation link signs in, in the browser that signed up

FUT-3474. A sign-up now leaves an `__Host-auth-signup-binding` cookie in the
browser that made it (on the taken-address branch too, so the answer still says
nothing about the address), and the confirmation link can open a session in
THAT browser only. What a host has to do:

- **Run the migration.** `auth_tokens.purpose` gains `SIGN_IN_GRANT`
  (`prisma/migrations/20261009200000_auth_sign_in_grant`); a store that refuses
  the value fails every sign-up.
- **On the wiring view, pass the raw `request`** to every e-mail route and map a
  raw answer (`{ response }`) through: `createApiEmailAuth` now answers
  `WireRouteAnswer` (the breaking change), because the sign-up's `Set-Cookie`
  cannot ride `{ status, body }`. Without `request` nothing breaks, but no
  binding is set and links sign nobody in. `@12-apps/wiring` ≥ 1.9.0.
- **Send JSON, from the same origin.** Every POST/PUT must be
  `application/json` and not cross-site or same-site (`Sec-Fetch-Site`), or it
  is refused 403 — that is what stops another site planting a binding (login
  CSRF). The packaged client already does; an SPA on a sibling origin calling
  these routes directly does not, and must go through its own origin.
- **Local development in Safari** verifies links but does not sign in: Safari
  refuses a `Secure` (`__Host-`) cookie on `http://localhost`. Chrome and
  Firefox accept it.
- **Wire `authenticateLink`** into `credentialsProvider` from
  `credentials.signInWithLink`.
- **Name the sign-in fields** if you render Auth.js's own sign-in page:
  `credentialsProvider({ labels })` takes `Partial<CredentialsProviderLabels>`
  (`name`, `email`, `password`); each key left out reads in English
  (`EN_US_CREDENTIALS_LABELS`: "Email and password", "Email", "Password"). A
  pt-BR host passes `PT_BR_CREDENTIALS_LABELS` from `./server`. `name`, when
  given, still wins over `labels.name`.
- **On the verify page, pass `onVerified` and `callbackUrl`** to
  `VerifyEmailScreen` to take over: `{ signedIn: true }` means navigate to the
  destination; `{ signedIn: false, email }` means send the person to sign in
  with `LoginPage`'s new `initialEmail` (hand it over as state, never in the
  URL). `/verify` now answers `{ email, canSignIn }` instead of `null`.

Limits, on purpose: a RESENT link carries no grant, so it verifies and signs
nobody in; a second sign-up in the same browser replaces the binding; an
unspent grant lives as long as its link (24 hours) and is not cleared by a
password change — it still needs both the mailed token and this browser.

## Migrating 1.x → 2.0 — one entry point per peer

This package shipped **fifteen** entry points; report-builder ships five. Eleven
of ours named a *module* rather than a boundary, so adopting this package meant
learning a map before you could import anything. The root was heavy on top of
that, so the split below is two moves, not one: subpaths fold inward, and the
runtime-bound half folds out to `./server`.

An entry point now marks a distinct **peer**, which is the rule report-builder
already follows: `./react` needs react, `./hono` needs hono, `./e2e` needs
playwright, `./notifications` needs `@12-apps/notifications`, and `.` needs none
of them.

### Removed exports, and what replaces each

| Removed | Replacement |
|---|---|
| `@12-apps/auth/config` | `@12-apps/auth` — same symbols (`authConfig`, `setSignInGate`, `setSessionAdminResolver`, `ExtendedSession`). Had no consumer anywhere. |
| `@12-apps/auth/admin` | `@12-apps/auth` — `isAdminEmail`, `parseAdminEmails`. |
| `@12-apps/auth/device-detection` | `@12-apps/auth` — `detectAppleDevice`, `DeviceInfo`. |
| `@12-apps/auth/password` | `@12-apps/auth` — the policy helpers and `PasswordPolicy`. Had no consumer anywhere. |
| `@12-apps/auth/tokens` | `@12-apps/auth` — `hashToken`, `issueToken`, `buildTokenLink`, `isTokenExpired`, `DEFAULT_TOKEN_TTL_MS`, `IssuedToken`, `IssueTokenOptions`. Had no consumer anywhere. |
| `@12-apps/auth/email-credentials` | `@12-apps/auth` — `createEmailCredentials` and its types. |
| `@12-apps/auth/react/screens` | `@12-apps/auth/react` — `createEmailAuthScreens`, `PT_BR`, `failureMessage`. |
| `@12-apps/auth/react/settings` | `@12-apps/auth/react` — `createEmailAuthSettingsScreen`, `PT_BR_SETTINGS`. |
| `@12-apps/auth/react/pages` | `@12-apps/auth/react` — `createAuthPages`, `PT_BR_PAGES`. |
| `@12-apps/auth/prisma` | `@12-apps/auth/server` — `createPrismaEmailCredentialsStore`, `createAuthSettingsStore`, `AuthDb`, `AuthSettingsDb`, `EmailIdentityDelegate`. This is where report-builder keeps `SavedReportDb`: a seam over a duck-typed client, not a dependency on a generated one. |

Unchanged: `.`, `./server`, `./react`, `./hono`, `./e2e`, `./notifications`.

### The root is now the LIGHT half — the bridge moved with it

Collapsing the subpaths would have made `.` expensive: it value-imported
`@auth/core` and applied the `AUTH_*` environment defaults as a module side
effect, so `import { hashToken }` loaded the whole framework and mutated config
from the environment. That is the opposite of report-builder, whose `.` is the
pure spec engine and whose `./server` is the runtime-bound half.

So the Auth.js bridge moved too:

| Also moved to `/server` | Why |
|---|---|
| `createApiAuth`, `ApiAuth`, `ApiAuthConfig` | the sanctioned adoption factory — exactly where report-builder keeps `createReportBuilder` |
| `auth`, `authHandler`, `handlers`, `authConfig` | the Auth.js runtime, plus the `setEnvDefaults` side effect |
| `credentialsProvider`, `CredentialsProviderConfig` | value-imports `@auth/core` |
| `setSignInGate`, `setSessionAdminResolver`, `ExtendedSession`, `SignInGate`, `SessionAdminResolver` | the config they mutate is the Auth.js one |
| `AuthConfig`, `DefaultSession`, `Session`, `User` | re-exported `@auth/core` types |

**`CREDENTIALS_PROVIDER_ID` deliberately stays on the root.** A browser
comparing `session.provider` needs that string and must not pull `@auth/core`
in to get it, which is why the id has always had its own module.

What `.` still gives you, with no peer at all: `createEmailCredentials` and its
types, the password policy and hashing, the token primitives, the admin
allowlist, `createInProcessRateLimiter`, and device detection.

`src/__tests__/light-root.test.ts` walks the root's import graph and fails if
anything in it ever reaches `@auth/core`, react, react-dom, hono or playwright
again — and fails the other way too, if the bridge stops being reachable from
`./server`, so the guard cannot be satisfied by deleting it.

## The one thing to know first

**This package owns no database tables.**

The session strategy is `jwt` with **no adapter**, so there are no
`User` / `Account` / `Session` rows, no Prisma partial to sync, and nothing to
migrate. The obvious assumption — "auth owns the user table" — is wrong here,
and acting on it would have you adopting migrations for tables nothing writes.

Your user record is *yours*. It is created by whatever your
{@link signInGate} does when it decides a sign-in is allowed. The package
decides **whether** someone may sign in and **what ends up in the token**;
everything about who they are in your domain stays with you.

## Backend

```ts
import { createApiAuth } from "@12-apps/auth";

const { handlers, auth, isAdmin } = createApiAuth({
  // REQUIRED in practice. With no gate every sign-in is refused — it fails
  // closed on purpose, so forgetting it gives you no sessions rather than open
  // registration.
  signInGate: async ({ email, name, image, provider }) => {
    const user = await findUserByEmail(email);
    return Boolean(user?.acceptedTermsAt);
  },

  // Optional. Decides `session.user.isSuperadmin` at sign-in. Pass the SAME
  // resolver your server-side gate uses, or the session claim and the gate can
  // disagree. Defaults to the `adminEmails` allowlist.
  sessionAdmin: (email) => isPlatformOwner(email),

  // Optional. Defaults to ADMIN_EMAILS. String or array.
  adminEmails: process.env.ADMIN_EMAILS,
});

export const { GET, POST } = handlers;
```

| Config | Default | Notes |
|---|---|---|
| `secret` | `AUTH_SECRET` | session encryption |
| `authUrl` | `AUTH_URL` | the **public** origin, not the internal one — see below |
| `basePath` | `AUTH_URL`'s pathname, else `/api/auth` | see below |
| `providers` | whatever the `*_CLIENT_ID`/`*_CLIENT_SECRET` pairs configure | Google, Facebook, Apple |
| `fetch` | the global `fetch` | every request of the environment's OAuth providers (discovery, token, userinfo), as `[customFetch]`; ignored with `providers` |
| `adminEmails` | `ADMIN_EMAILS` | comma-separated, or an array |
| `signInGate` | none → **refuse everything** | |
| `sessionAdmin` | the allowlist | |
| `signInPage` | `/login` | where every sign-in failure goes, unless `errorReturnsToStart` |
| `errorReturnsToStart` | `false` | opt-in: a failed OAuth sign-in returns to its start page — see below |
| `maxAge` | 30 days | seconds |

### Two settings that bite

**`authUrl` must be the public origin.** Behind a reverse proxy the app is
reached internally as `web:3000`, so the URL Auth.js would otherwise see is not
the one the browser used — and it derives the OAuth `redirect_uri` and the
cookie attributes from it. Without this, a user returning from the provider
lands on `http://web:3000`.

**`basePath` defaults to `/api/auth`, not Auth.js core's `/auth`.** Every OAuth
redirect URI already registered with Google, Facebook and Apple points at
`/api/auth`. Taking core's default silently invalidates all of them.

## Frontend

```tsx
import { createWebAuth } from "@12-apps/auth/react";

// Must match the backend's basePath.
const { SessionProvider, useSession } = createWebAuth();

function App() {
  return (
    <SessionProvider>
      <Routes />
    </SessionProvider>
  );
}

function SignInButton() {
  const { signIn, status } = useSession();
  return (
    <button disabled={status === "loading"} onClick={() => signIn("google")}>
      Continue with Google
    </button>
  );
}
```

`signIn` **rejects** if the CSRF token cannot be fetched, so a caller that set a
loading state before calling can clear it and surface the failure rather than
leaving the button stuck.

### Why sign-in is a form POST and not a link

Auth.js v5 answers a GET to `signin/:provider` with an `UnknownAction` →
`302 ?error=Configuration`, which reaches the user as "the provider did not
respond". The token has to be fetched and a hidden form submitted so the browser
performs a top-level navigation that follows the 302 to the provider.

### The callback URL is validated

`//host` — and its `/\host` backslash variant — are **not** paths: browsers
resolve them as protocol-relative external URLs, so a `startsWith("/")` check is
an open redirect. Anything not provably same-origin falls back to the current
page.

### Opt-in: a failed OAuth sign-in returns to the page that started it

**Off by default.** Auth.js sends every sign-in failure to one page,
`signInPage`. With `errorReturnsToStart: true` (or `setErrorReturnsToStart(true)`
on the legacy handler) the handler remembers instead the page the provider
button sat on — the sign-in POST's `Referer`, same origin only, in a 15-minute
`authjs.sign-in-start` cookie (`__Host-` on https) — and sends a failed round
trip back there, its query kept, with `?error=` set on it. So a host with
several sign-in pages, or one whose query carries a return, gets the person
back where they were.

**The condition for turning it on: every page of the host that can start a
sign-in renders `?error`.** The routes from `createAuthRoutes` do; a page of
the host's own must be checked. A start page that ignores `?error` would take
the person back to where they were with no word of what happened, which is
worse than today's `signInPage`.

With it on, a refused consent (`?error=access_denied`) arrives as
`error=OAuthCallback`, never as Auth.js's `OAuthCallbackError` or the
`Configuration` it reports when its `iss` check trips first. Every other code
— another provider error, a sign-in gate's `AccessDenied` — is Auth.js's.
With no usable `Referer` (another origin, a `no-referrer` policy) the failure
goes to `signInPage` as before, and so does a provider that answers with a
cross-site form POST (Apple's `form_post`): the browser does not send the
`SameSite=Lax` start cookie with it.

## Migrating from the legacy surface

The module-global surface still works and delegates to the same builder, so
there is no behaviour difference and you can move one host at a time:

```diff
-setSignInGate(signInGate);
-setSessionAdminResolver(isSuperadmin);
-export const { GET, POST } = handlers;
+const { handlers } = createApiAuth({ signInGate, sessionAdmin: isSuperadmin });
+export const { GET, POST } = handlers;
```

Prefer the factory in new code: the setters are mutable module state any
importer can overwrite, with an ordering constraint nothing enforces — install a
gate after the first request and every sign-in before it failed closed.

## E-mail and password

A third factory, same shape. It is **opt-in**: without `emailPassword` on
`createApiAuth` no credentials provider is registered, `callback/credentials`
404s, and nothing below exists.

```ts
import { createApiAuth, createEmailCredentials } from "@12-apps/auth";

const credentials = createEmailCredentials({
  store,     // your database, behind ~10 one-statement methods
  mailer,    // your copy, in your language
  settings,  // { enabled, requireEmailVerification } — read fresh on every call
  appUrl: process.env.AUTH_URL,
});

const { handlers } = createApiAuth({
  signInGate,
  emailPassword: { authenticate: credentials.authenticate },
});
```

The credentials provider is **appended** to the OAuth ones, never a
replacement. That is what lets one account carry both, which is the point: a
person who signed up with Google can add a password later and afterwards use
either.

### It owns its tables now

This used to say the opposite, and the change is the point of the 2.0 release.

`prisma/auth.prisma` owns `auth_credentials`, `auth_tokens` and
`auth_platform_settings`, with migrations beside them. Adopt them the way you
adopt report-builder's:

```bash
pnpm --filter @12-apps/auth prisma:sync   # copy the partial into your schema folder
# then your own plugin-migration sweep, which finds prisma/migrations here
```

The partial is **COPIED, never symlinked** — `npm pack` drops symlinked
entries, `turbo prune` dangles a link whose owner is not a declared dependency,
and Prisma `lstat`s a migration directory, so a symlinked one is silently
skipped: a green deploy that applied no schema.

Every user reference is an opaque `user_id` with **no foreign key into any host
table**, so these migrations apply in a repo whose users live under another
name, in another database, or not yet at all. That constraint is why the
credential columns are a table rather than columns on your `users`: a package
cannot add columns to a model it does not own.

**You still supply one thing** — who your users are. `EmailIdentityDelegate` is
three methods (`findByEmail`, `findById`, `upsert`) over your own user table.
Hand it to `createPrismaEmailCredentialsStore` from `./server` and the
credential rows, the tokens and the switches are handled here.

If you'd rather implement the store yourself, the seam is unchanged and the one
thing this package insists on still holds: `consumeToken` must be a CONDITIONAL
write (`UPDATE … WHERE consumed_at IS NULL`) that reports whether it affected a
row. That return value *is* the single-use guarantee — two clicks of one link
race, both read an unconsumed row, and a fake that just stamps the field lets
both through.

### The flows

| Call | For |
|---|---|
| `signUp` | create an account with a password |
| `verifyEmail` / `resendVerification` | prove the address |
| `requestPasswordReset` / `resetPassword` | "I forgot my password" |
| `setPassword` | signed in: change one, **or add the first one to a Google account** |
| `hasPassword` | which of those two the security screen should offer |
| `authenticate` | check credentials at sign-in |

Nothing throws for an ordinary refusal. Every call returns
`{ ok: false, reason }` from a closed vocabulary (`EmailAuthFailure`), so the
host maps codes to its own status codes and its own copy.

### Three decisions that are not obvious

**`requireEmailVerification` changes the sign-up CONTRACT, not just security.**
On, sign-up is non-enumerating: a taken address and a free one return the
identical value, and only the inbox learns the difference. Off, a new account
can sign in immediately — so sign-up has to be able to say `email-taken`. The
switch is choosing which of those two you want, and it is worth knowing that is
what it is choosing.

**Failing fast is the bug.** `authenticate` burns a real scrypt derivation on an
unknown address and on an account that only ever used Google, so that "no such
user" and "wrong password" take the same time. Skipping that work is the
intuitive optimisation and it turns response time into a directory of who has an
account.

**`resetPassword` marks the address verified.** Clicking a link delivered to an
inbox proves control of it exactly as a verification link does. Without this, an
unverified account that resets its password lands in a dead end: right password,
still refused.

### The session alone, and an app on a phone

`@12-apps/auth/react/session` carries the session, sign-in, sign-out and the
e-mail calls with no screen behind them. It runs in a browser and on React
Native, and needs no peer but React.

The screens (`./react`) and the web manifest run on React Native too, drawn by
`@12-apps/ui`. An app on a phone has no `location`, so it passes `navigate` to
`createWebAccountDeletion` (and to its web surface): a scheduled deletion and
the links of its notices leave through it. Without it the deletion is still
scheduled and the person signed out, and the screen stays where it is.

```tsx
import { createEmailAuth, createSessionAuth } from "@12-apps/auth/react/session";

const { SessionProvider, useSession } = createSessionAuth({
  basePath: "https://shop.example/api/auth", // absolute on a phone
  fetchImpl: appFetch,                        // sends this app's credential
  openSignIn,                                 // Google and Apple, below
  forgetSignIn,                               // clears the credential and the cookies
});
const emailAuth = createEmailAuth({
  basePath: "https://shop.example/api/auth/email", // absolute here too
  fetchImpl: appFetch,
});
```

- **`openSignIn({ provider, callbackUrl })`** is yours: open the system browser,
  wait for the person to come back, keep the credential `appFetch` sends, and
  answer `"signed-in"`, `"cancelled"` or `"failed"`. Bring the credential back as
  a one-time code traded with a verifier (PKCE), never as a token on a URL.
- `"signed-in"` with no session to read counts as failed. `"cancelled"` resolves
  quietly. A second tap on the same provider joins the attempt under way; a tap
  on another one rejects until the first settles.
- `openSignIn` must **always settle**: `"cancelled"` when the browser closes or
  the person comes back without finishing, and after a time limit of your own.
  The package has no timer, and a promise left open blocks every later sign-in.
- **The callback rule:** with `openSignIn`, a callback is a path inside the app
  (`/orders`). Anything else, an absolute address included, becomes `/`. The
  runtime's own address is never used: a development server may give a phone
  one. Without `openSignIn`, the browser's rule holds: a path, or an address on
  the page's own origin.
- **`forgetSignIn()`** is its counterpart, and an app that keeps a credential
  needs it: without it the credential stays, and the next read signs the person
  back in. It clears **everything on the device that proves the sign-in to this
  backend**: what `openSignIn` kept, and the app's cookies (example below).
- `signOut()` posts the sign-out, then awaits `forgetSignIn()` **even when that
  request failed or the phone is offline**, then reads the session. A failed
  request does not reject; your `appFetch` sees it, and should time out so that
  a dead network does not hold the sign-out.
- `fetchImpl` must **pass `signal` on to the request** and stop when it aborts:
  `signOut()` first lets the session reads still open finish, and stops those
  that take more than two seconds. That read's own answer is never shown, but
  the package cannot undo a cookie it stores after that. A read that was stopped
  is asked again once the sign-out is over.
- A sign-out request that hangs does not block the next sign-in: after the same
  two seconds, reads and sign-ins go on beside it. The two seconds count from
  when the read was asked, and include the sign-out's own wait for the open
  reads: after a long one, a read can go out beside a sign-out that does not
  hang. When the sign-out ends, a read still open beside it is stopped at once,
  not waited for. If the backend answers such a read and the sign-out at the
  same moment, the read can renew the session. `signOut()` reads the session at
  its end, so the screen then shows the person as signed in, which is true, and
  they can sign out again.
- **Resolving means it is gone; reject when any of it may still be there**, a
  cookie you cannot clear included. `signOut()` then rejects and the person
  still shows as signed in. Offline the package cannot check: a hook that
  resolves too early shows "signed out", and the person is signed in again when
  the network returns.
- `forgetSignIn` must always settle, may be called twice (nothing left to clear
  is a success), and a sign-in started during a sign-out ends signed out.
- Without `openSignIn`, `signIn(provider)` posts the form in a browser, as
  `createWebAuth` does, and rejects on a phone.
- Passwords and confirmation links need nothing extra to sign in. They leave the
  session in the app's cookies, not in the credential `openSignIn` keeps, which
  is why `forgetSignIn` clears both. Without `forgetSignIn`, only the backend
  ends that session, and `signOut()` rejects when it cannot be reached.

A `forgetSignIn` for an app that keeps its credential in `expo-secure-store` and
its cookies with `@react-native-cookies/cookies` (both are yours to choose):

```ts
async function forgetSignIn() {
  await SecureStore.deleteItemAsync("credential");
  // on iOS a failed delete still resolves, so read it back
  if (await SecureStore.getItemAsync("credential")) throw new Error("The credential is still there");
  await CookieManager.clearAll(); // every cookie of the app, HttpOnly ones too
  if (Platform.OS === "android") await CookieManager.flush(); // gone after a restart too
  const left = await CookieManager.get("https://shop.example/api/auth");
  if (Object.keys(left).length > 0) throw new Error("The cookies are still there");
}
```

### Browser

```tsx
import { createEmailAuth, createWebAuth, useAuthAction } from "@12-apps/auth/react";

const { useSession } = createWebAuth();
const emailAuth = createEmailAuth();          // POSTs to /api/auth/email/**

const { signInWithPassword } = useSession();  // resolves, never throws on a refusal
const forgot = useAuthAction(emailAuth.requestPasswordReset);
```

`signInWithPassword` does **not** navigate. The social flow has to — the browser
leaves for the provider and comes back — but a password answer is available on
the first response, and navigating anyway throws away the form and the error
with it. It posts with `X-Auth-Return-Redirect`, so Auth.js answers
`200 { url }` (setting the session cookie all the same) and the page reads the
outcome off that URL instead of following it.

Your six endpoints must answer `2xx { data }` on success and non-2xx
`{ error, reason }` on refusal, where `reason` is an `EmailAuthFailure`. That
code is what lets a screen say "that link has expired" instead of "something
went wrong" while the sentence itself stays in your language.

### A refusal floats under your header

The screens show a refusal (a wrong password, a taken e-mail) on a layer fixed
near the top of the window, not in the form, so it is on screen wherever the
page is scrolled. By default it sits an app bar's height plus a gap from the top
(`theme.spacing(9.5)`, 76px on MUI's 8px unit), which clears a 64px header. A
host whose fixed header is another height sets the offset on its root:

```css
:root {
  --auth-refusal-top: 88px; /* a 76px header, then the 12px gap */
}
```

With no fixed header at all, set it to the gap alone (`12px`). While the refusal
is up it reserves its room as the root's `scroll-padding-top`, so keyboard focus
scrolls clear of it, and it closes itself when focus lands on a control it
covers at the top of the page, where no scrolling can clear it.

### The button to the person's inbox

A host that binds `openExternal` on `@12-apps/ui` receives this button's address
(the webmail's own https page) there; without one it is a link to a new tab.
The provider's mark on it is a `data:` image, so a content policy with a strict
`img-src` must allow `data:`.

### A refusal over the form (React Native)

A React Native host mounts `<PortalHost>` (`@12-apps/ui/utility/Portal`) once at
its root, inside `UiProvider`: a refused sign-in is drawn there, over the app.
Without it the refusal is drawn inside the form, where a short window cuts it.

## 2.1 — the host drops to configuration

Everything below already worked in 2.0; what changed is that a host no longer
writes it. Three additions, each replacing a block every adopter was copying.
Nothing is removed, so a 2.0 host upgrades without editing anything.

### `createEnvAuthMailer` — the driver tree

`createAuthMailer` takes a RESOLVED driver, which left every host writing the
same thirty lines to decide *which* driver:

```ts
function driver(): EmailDriver {
  const provider = process.env.NOTIFICATIONS_EMAIL_PROVIDER;
  if (provider === "log") return sinkDriver;
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFICATIONS_EMAIL_FROM;
  if (provider !== "resend" || !apiKey || !from) return unconfiguredDriver;
  return EMAIL_DRIVERS.resend({ channel: "EMAIL", driver: "resend", apiKey, from });
}
```

Not one decision in that belongs to a product. "The log provider means the
sink", "a vendor with no key refuses rather than pretends", "an unknown vendor
name refuses rather than throwing at import" — each is a property of the auth
mail path, and getting any of them wrong fails the same way in every host:
reset links written to a log aggregator, or a sign-in flow that 500s at boot
because a secret is missing.

```ts
export const authMailer = createEnvAuthMailer({
  env: {
    provider: "NOTIFICATIONS_EMAIL_PROVIDER",
    apiKey: "RESEND_API_KEY",
    from: "NOTIFICATIONS_EMAIL_FROM",
    sinkFile: "AUTH_EMAIL_LOG_FILE",
    origin: ["APP_PUBLIC_URL", "AUTH_URL"],
  },
  drivers: EMAIL_DRIVERS,
  log: createFeatureLogger("auth-email"),
});
```

The variable NAMES stay yours, which is what keeps `@12-apps/notifications`'
rule intact — that package refuses to read `process.env` because "it cannot
know a host's variable names, and it must not be the thing that decides whether
a channel is on". Your deployment still decides, by which variables it sets.
This only performs the lookup those names describe, and performs it PER SEND:
a preview box reconfigured under a running process would otherwise keep sending
through whatever was set when the module first loaded.

`resolveAppOrigin` is the same fallback list on its own, for `appUrl` — the
origin host had that three-term chain written out in two files, and two
spellings of one fallback is how a deployment mails links built against a
different host than the flow uses.

### `mountEmailAuth` / `mountEmailAuthSettings` — the route file

`emailAuthRouter` returns a `Hono`, and a host on the `app/**/route.ts` layout
cannot export one of those. So both mounts ended with the same block: wrap in a
prefix, set a `notFound`, then re-export `GET`, `POST` and `PUT` as three
one-line functions. Copied twice in one repo is copied in every repo, and the
copy is where the two drift — forget `PUT` on one and the reset endpoint
answers 405 with nothing red anywhere, because no test drives a verb the file
does not export.

```ts
export const { GET, POST, PUT } = mountEmailAuth({
  path: "/api/auth/email",
  credentials: emailCredentials(),
  messages: PT_BR_MESSAGES,
  onSignedUp: stampTermsConsent,
  resolveUserId: async () => (await session())?.userId ?? null,
  notFound: () => Response.json({ error: "Not found." }, { status: 404 }),
});
```

`notFound` is optional and has no default: a 404 body is part of an API's own
vocabulary, and this package will not invent an envelope your other endpoints
do not use.

`before` is the seam for a gate whose refusals are not all 401. `resolveUserId`
answers `string | null`, and `null` becomes 401 for every refusal it can
express — so a host with a second refusal (signed in, but not permitted: a
**403**) cannot say so through it, and collapsing the two bounces somebody to a
sign-in they are already past. `before` runs in front of the router, in the
host's own statuses, and `resolveUserId` is then a pure read of somebody
already proven:

```ts
export const { GET, PUT } = mountEmailAuthSettings<{ operator: string }>({
  path: "/api/platform/auth-settings",
  before: async (c, next) => {
    try { c.set("operator", (await requireSuperadmin()).email); }
    catch (error) { return errorResponse(error); }
    return next();
  },
  resolveUserId: (c) => c.get("operator") ?? null,
  store,
});
```

### The tests came with the code

Behaviour this package owns is now asserted here rather than downstream. The
settings routes had **no test in this package at all** — their only coverage
was a host's `route.test.ts`, so a change to `patchOf` was covered by one
downstream repo and only until that repo stopped asserting it. Likewise the
settings SCREEN, and the status/401/body-parse behaviour of the Hono adapter,
which the descriptors' own tests cannot reach.

What stays in a host is the part a host genuinely owns: who may call these, and
which status a refusal answers.

## Adopting through `@12-apps/wiring`

The package now ships a **producer manifest**, so a host on the wiring contract
declares what it wants rather than writing mounts:

```ts
import { createWiringHost } from '@12-apps/wiring/consumer';
import { authManifest, authPlatformManifest } from '@12-apps/auth/manifest';
import { authServerManifest, authPlatformServerManifest } from '@12-apps/auth/manifest/server';

const host = createWiringHost({
  name: 'my-app',
  kind: 'server',
  // ONE delivery port, for every package that mails.
  ports: { email: { send: (to, message) => driver.send(to, message) } },
});

host.adoptServer({
  manifest: authManifest,
  server: authServerManifest({ loginUrl: `${origin}/login` }),
  bindings: {
    http: { mountPath: '/api/auth/email', config: { credentials, messages: PT_BR_MESSAGES } },
    email: {},                         // takes the host port above
  },
});

host.adoptServer({
  manifest: authPlatformManifest,
  server: authPlatformServerManifest,
  bindings: { http: { mountPath: '/api/platform/auth-settings', config: { store } } },
});

const { routes, mailers, db, areas, report } = host.assemble();
```

### Why there are two manifests

An `http` capability binds ONE mount path, and this package has two surfaces
that cannot share one:

| | mounted at | reachable by |
|---|---|---|
| `@12-apps/auth` | wherever the packaged browser client points | anybody |
| `@12-apps/auth-platform` | a path the host gates for operators | superadmins |

They differ in audience, path and gate — and in the origin host, in MCP
exposure too: the platform pair is off the tool surface by exclusion, because a
tool that could turn verification off would open unverified registration on the
whole platform in one call. Folding them into one manifest would mean the
aggregate could not express that difference.

The manifest **name** is a wiring identity, not an npm package name. The
consumer keys adoption and its report on it.

### The actor inverts

Under `emailAuthRouter` the package held a `resolveUserId` callback and turned
`null` into 401. Under the contract the HOST resolves the caller and hands it in
as `WireRequest.actor`. That is the better half of the seam: `resolveUserId`
could only ever express one refusal, so a host whose gate has a second one —
signed in, but not permitted, a **403** — had nowhere to put it, and collapsing
the two bounces somebody to a sign-in they are already past.

What the ROUTE still decides is whether it needed anybody at all: `session` is
a property of the endpoint, not of the host, and a host restating it per route
would eventually restate one of them wrong.

`emailAuthRouter`, `mountEmailAuth` and the raw descriptors are all unchanged,
so a host not on the contract is untouched.

### The web half

`createWebEmailAuth` is the `surface` capability, and it is also just the
composition every host was writing by hand: build the transport, hand it to the
screens, hand those to the pages, re-export the nine components. In the origin
host that was a 44-line barrel in a shared SPA package, doing nothing a second
host would do differently — and a recipe hosts can get subtly wrong: forget
`useSession` and the two sign-in forms render but cannot sign anybody in, with
nothing red until somebody tries.

```ts
export const auth = createWebEmailAuth({
  basePath: '/api/auth/email',
  copy: PT_BR, pages: PT_BR_PAGES, useSession, Link,
});
// auth.LoginPage, auth.SignupPage, auth.ForgotPasswordScreen, … auth.client
```

`areas` travel with the version, which is the point: an area a release adds
shows up in `assemble()`'s report rather than in a bug about a page nobody
mounted. Screen names are the KEYS of the built surface, and a test asserts
they resolve — a rename that did not reach the surface is a host-side undefined
component, which renders as a blank page with nothing in any log.

## Deleting one's own account (`accountDeletion`)

A person deletes their own account with a grace window (`graceDays`, a whole
number of days, at least 1): scheduling signs them out everywhere at once, a
fresh sign-in during the window reaches only "Sua conta será excluída em
<data> — Cancelar exclusão / Sair", and the purge runs when the window ends.
Every schedule, cancel and purge is audited through the host's writer; the
person is mailed at scheduling, 7 days and 1 day before the purge ("não dá
para recuperar"), and on cancel. A window of 7 days or less sends no 7-day
reminder; one of a single day sends neither reminder.

1. **Schema.** `pnpm --filter @12-apps/auth prisma:sync` copies
   `AuthAccountState` (`auth_account_states`, no foreign key) and its migration.
2. **API.** `createApiAuth({ …, accountDeletion: { graceDays, timeZone,
   userIdByEmail, resolveCaller, hasPassword, checkPassword, blockers,
   forfeits, onScheduled, erase, emailOf, mail, audit, getDb } })`.
   - Sign-in stamps `uid` (the host's claim, or `userIdByEmail`), `sv` (the
     session epoch) and, for a provider in `freshSignInProviders` (default
     `google`), `at`.
   - `auth()` answers no session for a token signed in before the last
     scheduling or cancel, after the purge, **or while the deletion is
     pending** — fail-closed, so a host route cannot serve a pending session
     by forgetting a check. The deletion's own routes read the caller with
     `apiAuth.auth(request, { allowPending: true })` in `resolveCaller`.
   - `GET <basePath>/session` (the endpoint a SPA boots from) answers the same:
     `{}` and the cookie cleared for a revoked token, `deletion.purgeAt` on a
     pending one.
   - Mount `apiAuth.accountDeletion.routes` (`GET`, `POST`, `cancel` at
     `<mount>/cancel`).
   - A host that reads sessions another way calls
     `apiAuth.accountDeletion.standing(uid, { sv })` where it resolves the user.
   - **The password's attempt limit is the host's.** `checkPassword` is the
     host's own sign-in check and must include its rate limit; the package
     adds none.
   - The check reads the row every request (one primary-key read, no cache),
     so a revocation holds on every instance at once.
3. **Job.** Hand `apiAuth.accountDeletion.job` to the host's runner
   (`defineJob({ ...job, queue })`): one hourly sweep flushes the mail outbox,
   sends the due reminders and runs the due purges, paged so no row starves
   another. `sweep(now)` is idempotent and callable directly. `erase` must be
   idempotent: a failed purge keeps a 30-minute lease and runs again after it
   — and a purge slower than the lease may be run (erase and its audit) twice
   by two passes — and a purge once claimed can no longer be cancelled. Until
   it is claimed, the person may still cancel, even past the date. Failures go to
   `onError` (default `console.error`).
4. **Mails.** Each one goes through a one-slot outbox on the row and is cleared
   only once it left, so an outage (or an e-mail the host cannot find yet) is
   retried, never lost. Each send first takes the slot (a 5-minute lease keyed
   on the kind and the purge date, re-checking that the window is still the one
   the mail names), so two passes never both send, and a mail for a window
   that was cancelled or re-scheduled is not sent. **One duplicate is
   possible:** a process that dies after the mail left and before the slot was
   cleared sends it again once the lease expires. A mail never holds the
   purge: a due purge runs first, and a mail still owed to a purged account is
   dropped. `accountDeletionMail(kind, purgeAt, locale, timeZone)` gives the
   subject, the line and the button for the host's own layout.
5. **Web.** `createWebAuth({ accountDeletion: { mount, facts, timeZone } })`
   gives `webAuth.accountDeletion.DeleteAccountPage` and
   `PendingDeletionScreen`; render the latter in place of everything while
   `pendingDeletionOf(session)` is set. `facts.goes` / `facts.stays` say what
   the host erases and keeps: they are the host's promises, so the package
   ships none. A cancel moves the session epoch too, so the person signs in
   again after it. The page draws its own card (capped at 720px) and its own
   `h1` ("Excluir conta"): mount it where the host's frame does not repeat that
   title. `blockerAction(kind)` and `forfeitAction(kind)` give each link's words
   per kind (a vale cannot be refunded; credit can).
   A host that adopts through a wiring host (`createWiringHost().adoptWeb`)
   rather than building `createWebAuth` itself adopts
   `authAccountDeletionWebManifest` (`@12-apps/auth/manifest/web`) with
   `{ manifest: authAccountDeletionManifest, web: authAccountDeletionWebManifest }`:
   its surface takes the same config plus `useSession`, in one object
   (`createWebAccountDeletionSurface`).

What stays in the host is configuration: its blockers, what is given up (and
how the host zeroes it at the purge), and its erasure of every row that holds
the person.
