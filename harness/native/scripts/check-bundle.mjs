// Reads the ANDROID export for what must and must not be in it.
//
// `expo export --platform android` runs Metro for a native platform with no
// emulator involved, so it is the cheapest proof that the `react-native` export
// condition resolves where it matters: in the bundle a device would load. The
// assertions are strings the two renderers cannot share — the web build
// imports `@mui/material` and `react-dom`; the native build draws its icons
// from the generated path data and reads `UiThemeContext`.
//
// Usage: node scripts/check-bundle.mjs dist/android
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist/android';

function bundles(dir) {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return bundles(full);
    return /\.(hbc|js)$/.test(entry) ? [full] : [];
  });
}

const files = bundles(root);
if (files.length === 0) {
  console.error(`check-bundle: no bundle under ${root} — did \`expo export --platform android\` run?`);
  process.exit(1);
}
const source = files.map((file) => readFileSync(file, 'latin1')).join('\n');

// Metro strips import specifiers from a production bundle (they become
// `_dependencyMap` indices), and MUI builds its class names at runtime, so a
// package name or a class name proves nothing. These are RUNTIME LITERALS that
// exactly one renderer carries, checked against real exports of this harness:
// the native react-native-svg elements register `RNSVGSvgView`/`RNSVGPath`
// (absent from the web export, which draws through react-native-svg's DOM
// shapes); react-dom keys its container fibers `__reactContainer$`; emotion
// tags every style element `data-emotion`; MUI's Button asks the theme for
// overrides by the name `MuiButton`.
const MUST_CONTAIN = [
  ['the native react-native-svg elements (the native Icon)', 'RNSVGSvgView'],
  ['the harness gallery', 'section-button'],
  // ApiError's default message, from @12-apps/app-shell/api's core/api chunk:
  // the portable non-UI entries resolved and were bundled (FUT-6996).
  ['@12-apps/app-shell/api', 'API request failed with status'],
  // The trail, one source for both platforms: the lines below say it drew the native pieces (FUT-7309).
  ['the trail of @12-apps/audit/react', 'audit-log-actor-action-'],
  // What a sign-in that did not finish rejects with: the session was bundled (FUT-7308).
  ['@12-apps/auth/react/session', 'The sign-in did not complete'],
  // The last screen of the entry was bundled with the rest (FUT-9320).
  ['the screens of @12-apps/auth/react', 'delete-account-view'],
  // One sentence of the English packs, and the key a parked order is kept under:
  // the two native-safe entries of payments-frontend were bundled (FUT-7155).
  ['@12-apps/payments-frontend/locales', 'Keep the saved document'],
  ['@12-apps/payments-frontend/hosted-return', 'payments.checkout.hostedOrder'],
  // What the PII scrub answers for a URL it cannot read: the native root of
  // observability-frontend was bundled with its scrubber (FUT-7231).
  ['the @12-apps/observability-frontend root', '[unparseable-url]'],
  // The mail preview page was bundled. It is one page for both platforms, so
  // the MUI and emotion lines below are what say it drew the native pieces.
  ['the @12-apps/notifications/email/previews/react page', 'email-preview-filter'],
  // The feature flags page, one for both platforms too.
  ['the @12-apps/feature-flags/react page', 'ff-flag-list'],
  // The column a toast stands in when no host is mounted. The host is one source
  // for both platforms, so the lines below say it drew the native pieces (FUT-7304).
  ['the toast host of @12-apps/notifications/toast/react', 'toast-viewport-standalone'],
  // The preferences screen, which the entry loads on demand (FUT-7316).
  ['the preferences screen of @12-apps/notifications/react', 'notification-prefs-view'],
  // The dock of the attention button, and the error of the one queue it shares with
  // `./attention`: the device's build and its queue were both bundled (FUT-9324).
  ['the attention button of @12-apps/notifications/attention/react', 'attention-dock'],
  ['the queue of @12-apps/notifications/attention', 'AttentionWiringError'],
  // What a list with no provider says, which only the native build has, and the
  // line every caught crash prints: both entries of a route were bundled (FUT-7307).
  ['the native @12-apps/app-shell/react/server-data-views', 'no ListSearchProvider above this list'],
  ['@12-apps/observability-frontend/react', '[route] page crashed'],
  // What the native factory says of an address it refuses, and the consent
  // dialog's button, which the shell loads on demand (FUT-7307).
  ['createNativeAppShell of @12-apps/app-shell/react', 'must be an absolute http(s) address'],
  ['the consent dialog of @12-apps/app-shell/react', 'terms-consent-accept'],
  // What the guided section says outside its provider, and a block of the landing:
  // the section and the connect flow that runs on it were bundled (FUT-7313).
  ['the guided section of @12-apps/onboarding', 'useOnboarding must be used within'],
  ['the connect flow of @12-apps/mcp/react', 'ai-capability-examples'],
  // `expo-camera` registers its native view under this name: the native
  // QrCamera reached Metro with the camera it drives, not the web reader.
  ['expo-camera\'s native view (the native QrCamera)', 'ExpoCamera'],
  // `react-native-webview` registers its native view under this name: the
  // native HtmlFrame reached Metro with the web view, not the web's iframe.
  ['react-native-webview\'s native view (the native HtmlFrame)', 'RNCWebView'],
  // The default test id of the wait's screen: the charge screens of
  // `@12-apps/card-terminal/react` were bundled, from their one set of files.
  ['the charge screens of @12-apps/card-terminal/react', 'terminal-wait'],
  // A container name only the panel's native build carries (FUT-7240).
  ['the native tender split of @12-apps/payments-frontend/tender-split', 'tender-actions'],
  // The upload page, one for both platforms (FUT-7315).
  ['the upload page of @12-apps/storage/react', 'storage-upload-page'],
  // A chip of the list's card and a box of the form's last step: the whole admin was
  // bundled, from one set of files for both platforms (FUT-9322).
  ['the list of @12-apps/discounts/react', 'discount-card-scope-'],
  ['the form of @12-apps/discounts/react', 'discount-first-order-only'],
  // What the pull says of itself on a device with nothing to run (FUT-7299).
  ['the pull of @12-apps/pwa/react/pull-to-refresh', 'pwa: pull-to-refresh not mounted'],
];
const MUST_NOT_CONTAIN = [
  ['react-dom', '__reactContainer$'],
  ['emotion', 'data-emotion'],
  ['MUI', 'MuiButton'],
  // The `@12-apps/app-shell` root has a react-native build (FUT-7154), and the
  // harness imports `loadRouteChunk` from it. That call settles on either
  // build, so the spec cannot tell them apart. The web root's chunk recovery
  // keys its reload guard in sessionStorage under this name, and no chunk the
  // native root reaches holds it. Metro does not tree-shake, so the key shows
  // up if Metro ever falls back to the web root.
  ['the web app-shell root (chunk recovery)', 'spa:chunk-reload-at'],
  // The browser SDK names itself this way on every event. The web root of
  // observability-frontend loads it with a dynamic import, which Metro bundles
  // too, so the name shows up if Metro ever falls back to that root (FUT-7231).
  ['the web observability-frontend root (@sentry/react)', 'sentry.javascript'],
  // The drawn pieces of `@12-apps/pwa` have one source and import the services
  // by their plain name, so only the platform extension picks the device's. Each
  // name is an API the web service calls, and shows up if Metro picks that one.
  ['the web install prompt of @12-apps/pwa', 'beforeinstallprompt'],
  ['the web reload of @12-apps/pwa', 'getRegistration'],
  ['the web pull gesture of @12-apps/pwa', 'scrollingElement'],
  // The browser's sound of the attention button: its web build, if Metro ever falls back to it (FUT-9324).
  ['the web sound of @12-apps/notifications/attention/react', 'webkitAudioContext'],
];

let failed = false;
for (const [what, needle] of MUST_CONTAIN) {
  if (!source.includes(needle)) {
    console.error(`check-bundle: MISSING ${what} (${needle.slice(0, 40)}…)`);
    failed = true;
  }
}
for (const [what, needle] of MUST_NOT_CONTAIN) {
  if (source.includes(needle)) {
    console.error(`check-bundle: FOUND ${what} ("${needle}") in the android bundle — the web renderer leaked into Metro`);
    failed = true;
  }
}
if (failed) process.exit(1);
console.log(`check-bundle: ${files.length} bundle file(s) under ${root}; native renderer present, web renderer absent.`);
