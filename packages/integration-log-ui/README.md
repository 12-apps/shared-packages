# @12-apps/integration-log-ui

The integration diagnostics screen (FUT-571): the failures of every integration
in a 1 h / 24 h / 48 h window, grouped by integration, operation, error class
and outcome, with the latest attempt's redacted request and response and the
timeline of each correlation id. Refused groups are marked in the list.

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
