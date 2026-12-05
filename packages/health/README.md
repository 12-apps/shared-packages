# @12-apps/health

The two endpoints every service answers, declared once and mounted by any host
through [`@12-apps/wiring`](../wiring/README.md):

| route | answers |
|---|---|
| `GET /health` | `200 {"status":"ok","checks":{…}}` when every check passed, `503 {"status":"error",…}` when any failed |
| `GET /version` | `200 {"name","version","revision"?,"builtAt"?,"environment"?}`, the build the process runs |

Both are `public`: a probe (a deploy's smoke step, a load balancer, an uptime
monitor) carries no session.

## Checks

A check is a named function the host supplies. It passes when it resolves; it
fails when it throws, rejects or resolves `false`; it times out after
`timeoutMs`. Every check runs in parallel, so `/health` takes as long as the
slowest one, never their sum.

```json
{ "status": "error", "checks": { "db": { "status": "ok", "durationMs": 4 }, "redis": { "status": "timed out", "durationMs": 2000 } } }
```

The body never carries an error's message (it can name a host, a user or a
query, and the route is public). The real error goes to `onFailure(name, error)`,
the host's logger.

## Mounting it with wiring

```ts
import { createWiringHost } from "@12-apps/wiring/consumer";
import { healthManifest } from "@12-apps/health/manifest";
import { healthServerManifest } from "@12-apps/health/manifest/server";

const host = createWiringHost({ name: "api", kind: "server", ports: { loggerFor } });
host.adoptServer({
  manifest: healthManifest,
  server: healthServerManifest,
  bindings: {
    http: {
      mountPath: "/api",
      config: {
        version: { name: "web", version: process.env.APP_VERSION!, revision: process.env.GIT_SHA, environment: "qa" },
        checks: {
          db: () => prisma.$queryRaw`select 1`,
          redis: async () => (await redis.ping()) === "PONG",
        },
        timeoutMs: 2000,
        onFailure: (name, error) => log.warn(`health check ${name} failed`, error),
      },
    },
  },
});
const { routes } = host.assemble(); // GET /api/health, GET /api/version
```

The host's own wiring adapter turns the assembled routes into its framework's
handlers, as it does for every other package.

## Without wiring

`createApiHealth(config)` returns the same `{ routes }`, and
`runHealthChecks(config)` the report alone, for a host that mounts by hand.
