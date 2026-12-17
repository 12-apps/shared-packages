# Adopting @12-apps/desktop-shell

A **leaf library for a second process.** It mounts nothing in your web app: it
is consumed by an Electron main process that talks to your host over HTTP, so
there is no route to register, no table to migrate and no manifest to wire.
Its `./server` half is plain functions your OWN routes call once they have
authenticated the caller.
(Recorded as an argued exemption in `.wiring-conformance.json`.)

## The standardized surfaces

| Surface | Export | What the host does |
|---|---|---|
| **Status** | `@12-apps/desktop-shell` | `deriveShellStatus(state)` → the one word every surface says. `createSupervisor({ run })` keeps a loop alive with the same backoff curve `@12-apps/realtime` uses. |
| **Autostart** | `…/autostart` | `createAutostart({ platform, id, entry, backgroundArgs, loginItem, files })` → `{ isEnabled, enable, disable, set }`. |
| **Session** | `…/session` | `createSessionWatch({ jar, spec })` and `guardSession(fetch, onUnauthorized)`. |
| **Electron** | `…/electron` | `startDesktopShell(options)` → the tray, the windows, the single-instance lock. Returns `null` when this process is a second copy. |
| **Telemetry** | `…/telemetry`, `…/electron` | `startCrashReporting()` → `{ telemetry, started }`, before `app.whenReady()`. `telemetry.breadcrumb(text)` as things happen; `telemetry.flush(send)` whenever there is a session to send with. |
| **Updates** | `…/updates`, `…/electron` | `createUpdateManager({ updater: autoUpdater, cookie, platform, settings, onState })`; feed `onState` into `createAutoInstall({ autoUpdate, busy, failedBefore, install })`. |
| **Menu bar** | `…/updates`, `…/electron` | `wireUpdates({ create, telemetry, busy, autoUpdate, menuCopy, bannerCopy, extraMenuItems, showBanner, onWindowShown })` before `startDesktopShell` — see below. |
| **Serving builds** | `…/server` | `serveDesktopAsset(request, { directory, assets, objectPrefix, missingCode, storage })` and `serveNamedDesktopAsset({ directory, objectPrefix, file, missingCode, storage })` from routes that authenticate first. `storage` is the host's bucket as `{ head, presign, get }`. |
| **Crash intake** | `…/server` | `desktopReportSchema` as the route's body validator, `createReportBudget({ perHour })`, then log `describeDesktopReport(report, { label, fields })` as one line. Needs `zod`. |
| **Releases** | bin `desktop-shell-upload-release` | Run from CI after `electron-builder`, with `@aws-sdk/client-s3` in the host's devDependencies. |
| **Prisma** | — | **None.** This package owns no tables. |
| **Wiring manifest** | — | **None, deliberately.** Nothing mounts itself in a web host: `…/server` is plain functions the host's own routes call after their auth. |

## What the host must supply

1. **The session cookie's NAME.** Taken as config rather than derived, because
   the derivation belongs to whichever auth library you run. An Auth.js host
   passes `sessionCookieName(...)` from `@12-apps/auth/server`, which mirrors
   the `__Secure-` prefix rule the server side already applies. A name guessed
   here would fail **silently** — the agent would report itself signed out
   while holding a perfectly good session.

2. **A copy pack and an icon per status.** `TrayCopy.status` is a record over
   every `ShellStatus`, so a state added upstream stops your build rather than
   rendering an empty tooltip.

3. **The work.** `onSignedIn(context)` is where your app starts. The context
   carries a `fetch` bound to the shell's partition (so the cookie rides every
   request), `setLink` and `setFault`.

## The five rules that bite

1. **Register the background flag, and read it.** `backgroundArgs:
   ["--background"]` is not decoration: it is the ONLY signal that exists on
   Windows and Linux for "the session started me". Without it every boot opens
   a window, which is the fastest way to get an agent uninstalled. macOS also
   answers `wasOpenedAtLogin`; pass both to `startedInBackground`.

2. **`Hidden=true` means switched OFF.** The XDG key reads like "start
   invisibly" and means the opposite. `desktopEntryFile` writes `Hidden=false`
   and a test pins it.

3. **Quote the Exec path.** Done for you — and the reason is a home directory
   with a space in it, where an unquoted entry starts `/home/maria` and reports
   nothing at all.

4. **Windows hide, they do not close.** The shell intercepts every `close`.
   Do not add `app.quit()` to a window handler: the tray's Quit is the only
   way out, and `window-all-closed` is deliberately a no-op.

5. **Read the autostart state BACK after setting it.** Every platform can
   refuse silently — a policy, a read-only home, a sandbox — and a checkbox
   that ticks itself on a change that did not happen is worse than one that
   refuses to move. `startDesktopShell` does this; a host driving `createAutostart`
   directly must too.

## Wiring the updater

```ts
import { autoUpdater } from "electron-updater";
import { createAutoInstall, createUpdateManager } from "@12-apps/desktop-shell/updates";
import {
  sessionCookieReader,
  startCrashReporting,
  updaterFileLogger,
  type SessionRef,
} from "@12-apps/desktop-shell/electron";

const { telemetry } = startCrashReporting();
const sessionRef: SessionRef = { current: null }; // set in onSignedIn
autoUpdater.logger = updaterFileLogger();

const updates = createUpdateManager({
  updater: autoUpdater,
  cookie: sessionCookieReader(sessionRef, cookieName), // omit for a public feed
  platform: process.platform,
  settings: () => ({ autoUpdate: prefs.autoUpdate, feedUrl: feedFor(prefs) }),
  onState: createAutoInstall({
    autoUpdate: () => prefs.autoUpdate,
    busy: () => workInProgress,
    failedBefore: () => telemetry.failedInstall(),
    install: async (version) => {
      await telemetry.installing(version);
      updates.install();
    },
  }),
});
```

Four things to get right:

1. **The feed URL is yours.** `settings().feedUrl` is read before every check,
   so it can depend on who is signed in. `null` means "nothing to ask yet" and
   answers `idle`, not `failed`. With a `cookie` port the session goes to that
   URL as a header, so it must be the host's own origin — never a CDN or a
   third party.
2. **Call `telemetry.installing(version)` before `updates.install()`.** It is
   the only way the next start can tell a failed install from a clean one.
3. **Gate the menu.** A host that draws the updater into an application menu
   rebuilds only when `sameMenu` says it changed, and through `createMenuGate`
   wired to `menu-will-show`/`menu-will-close` — replacing a menu under an open
   popup crashes Windows.
4. **Crash reporting takes the single-instance lock first.** Call it before
   `startDesktopShell`; a second copy then leaves the running copy's marker
   alone, and an update's relaunch waits for the old process to let go.

## The menu bar and one install path

`wireUpdates` owns the menu bar (File with the host's `extraMenuItems` first,
then Quit; Edit on macOS only; Help with the check, the restart, the version
and the updater's state), the manual check's message box, breadcrumbs and
auto-install. Every install — the host's button (`install()` on the manager
it returns), the menu, the box, the automatic restart — calls
`telemetry.installing(version)` first. The host keeps its windows:

```ts
const updates = wireUpdates({
  create: (onState) => createUpdateManager({ updater: autoUpdater, platform, settings, onState }),
  telemetry,
  busy: () => workInProgress,
  autoUpdate: () => prefs.autoUpdate,
  menuCopy,              // every word, incl. `title` for the message box and `updates`
  bannerCopy,
  extraMenuItems: [{ label: myCopy.settings, click: openSettings }],
  showBanner: (banner) => mainWindow()?.webContents.send("my-app:update", banner),
  onWindowShown: (listener) => whenMainWindowShown(listener),
});
```

A host with no application menu on purpose (every key belongs to its page)
passes `menu: false` and leaves out `menuCopy`, `extraMenuItems`: the type
refuses them. `installAppMenu` is then never called and nothing is rendered on
a state change (`menu: false` leaves the menu bar to the host; remove Electron's
default with `Menu.setApplicationMenu(null)`); the install path, auto-install, breadcrumbs, banner and
`onWindowShown` behave exactly as with a menu. A host rule such as "never
install while busy" stays the host's, around `updates.install()`.

`bannerCopy` and `showBanner` are optional together, and so is `onWindowShown`:
a host with no window strip leaves them out.

The menu is never rebuilt while one of its popups is open, and only when what
it says changes — both enforced in `installAppMenu`.

## Serving builds and receiving reports

The routes stay the host's: authentication, tenancy, paths and the logger.
`…/server` answers once they have decided the caller may ask. The storage port
answers "not there" as `false` / `null`; any error it throws reads the same, so
a missing build is always the route's coded 404 and never a redirect to the
bucket's error page. The S3 client behind it is the host's.

## Packaging

This package ships TypeScript source, like the rest of the repo. Bundling the
main process (esbuild/electron-vite) and producing installers
(`electron-builder`) is the host's, because the artefact is branded: an icon, a
product name, a signing certificate and an update feed are all things a library
cannot own. Uploading the artefacts is not: `desktop-shell-upload-release` reads
`S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (and optionally
`S3_REGION`, `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE=1`) and uploads each file
under `<key-prefix>/`, installer before channel file in the order given.

**Unsigned builds run but are refused-looking.** Windows SmartScreen shows an
"unrecognized app" wall and macOS Gatekeeper refuses an un-notarized bundle
outright. For a shop owner, either is where the feature ends. That is a
certificate and a release pipeline, not code.

## A computer with a device credential and no account

An agent can be connected to a store by a code, with no account signed in. Pass
`paired: () => credentialIsHeld()` to `startDesktopShell` and call
`shell.setPaired(true | false)` when the credential is saved or revoked. The
status is then `paired` (its own icon and line, both optional and read as
`online` when you give none), and it ranks BELOW a fault and a link problem, so
those still reach the tray. The menu offers settings and no sign-out. A
signed-in session and a signed-out, unpaired computer behave as before.
`shell.refreshTray()` repaints the tray on demand: never rewrite autostart for it.
