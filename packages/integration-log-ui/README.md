# @12-apps/integration-log-ui

The integration diagnostics screen (FUT-571): the failures of every integration
in a 1 h / 24 h / 48 h window, grouped by integration, operation, error class
and outcome. Opening a group lists every attempt it holds (time, store, HTTP
status, error code and message; at most 500, newest first) and draws the chosen
one, the newest by default, with its redacted request and response and the
timeline of each correlation id. Refused groups are marked in the list.

An optional `errorCode(attempt)` prop says how the list writes an attempt's
code (a provider that records a subcode beside it); it defaults to
`error.code`.

```tsx
import {
  IntegrationDiagnosticsScreen,
  PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES,
} from '@12-apps/integration-log-ui';

<IntegrationDiagnosticsScreen client={client} messages={PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES} />;
```

## The client

The screen reads only through an `IntegrationDiagnosticsClient` the host
implements over `@12-apps/integration-log`'s reader (`failureSummary`, `list`,
`timeline`, and an optional `listTenants` that turns the store filter on). The
host decides the scope: hold one client per scope.

**Revive the dates.** The client's types carry `Date` objects
(`FailureGroup.lastSeen`, `IntegrationAttempt.startedAt` and `expiresAt`, and
the summary window). An adapter over HTTP receives them as ISO strings from
JSON and must turn them back into `Date`s before returning, or the screen's
relative times and timeline order break.

## Copy

Every user-facing string comes from the required messages pack: `./pt-BR` and
`./en-US` ship, and a host may pass its own.

## Mounting in a host shell

The screen pins its header (title and the copy-for-support button) at every
width, and on a wide screen pins the detail just under it. On a phone, "back"
from a detail returns the list to the exact scroll it was opened from.

- **Scroll.** The screen saves and restores the scroll of its nearest
  scrolling ancestor, and of the window when no ancestor scrolls, so it works
  in a shell whose content area is the scrolling element.
- **`stickyTop`** (optional, px, default `0`): where the pinned header sits,
  from the top of the scrolling element. Sticky offsets are measured inside the
  scrolling container's padding, so a container with top padding shows a strip
  of rows above the header; pass minus that padding (`stickyTop={-16}` for
  16px) to pin the header flush with the container's edge.

## On a phone

`.` and `./manifest/web` carry a `react-native` condition, so Metro resolves
the same screen drawn by the native half of `@12-apps/ui`. Every screen is one
shared file; only the services of `./platform`, `./escape-back` and
`./scroll-parent` have a `.native` twin. What differs on a device:

- **Copy for support.** React Native ships no clipboard. Pass `copyText` (over
  the clipboard module the app installs), or the button says it could not copy.
- **Pinning.** Nothing is pinned, so `stickyTop` has no effect.
- **Back.** Android's Back closes the detail, as Escape does on the web.
