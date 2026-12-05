/**
 * `@12-apps/health` — the two endpoints every service answers.
 *
 * - `GET /health` runs the host's named checks (the database, the cache, a
 *   queue) in parallel, each under `timeoutMs`, and answers `200` when every
 *   one passed or `503` when any failed. A probe (a deploy's smoke step, a
 *   load balancer, an uptime monitor) reads the status code; a person reads
 *   which check failed and how long each took.
 * - `GET /version` answers the build this process runs: what a deploy
 *   verifies after it ships ("is the new build live?").
 *
 * Both routes are `public`: a probe carries no session. That is why a failed
 * check answers only "failed" or "timed out" and never the error's message,
 * which can name a host, a user or a query; the message goes to `onFailure`,
 * the host's logger.
 *
 * The routes are the wiring contract's framework-neutral shape, so a host
 * mounts them with `@12-apps/wiring`'s `adoptServer` (`./manifest/server`)
 * under the prefix it likes (`/api` → `/api/health`, `/api/version`).
 */

/** One check: resolves to pass; throws, rejects or resolves `false` to fail. */
export type HealthCheck = () => Promise<unknown> | unknown;

/** The build the process runs. Every field is the host's to supply. */
export interface HealthVersion {
  /** The service's name (`web`, `realtime-gateway`). */
  name: string;
  /** The released version, or the deploy's tag. */
  version: string;
  /** The revision (sha) the build was made from. */
  revision?: string;
  /** When the build was made, ISO 8601. */
  builtAt?: string;
  /** Where it runs (`qa`, `production`). */
  environment?: string;
}

export interface HealthConfig {
  /** What `GET /version` answers; a function is read on every request. */
  version: HealthVersion | (() => HealthVersion);
  /** Named checks; none means `/health` reports only that the process answers. */
  checks: Readonly<Record<string, HealthCheck>>;
  /** How long one check may take before it counts as failed. */
  timeoutMs: number;
  /** Told about every failed check, with the real error, for the host's logs. */
  onFailure?: (name: string, error: unknown) => void;
  /** Milliseconds, for the durations; the tests pass a fake. */
  now?: () => number;
}

export type HealthCheckStatus = "ok" | "failed" | "timed out";

export interface HealthCheckReport {
  status: HealthCheckStatus;
  durationMs: number;
}

export interface HealthReport {
  status: "ok" | "error";
  checks: Record<string, HealthCheckReport>;
}

/** A route in the wiring contract's shape (a structural twin of `WireRoute`). */
export interface HealthRoute {
  method: "GET";
  path: "/health" | "/version";
  kind: "public";
  handle(request: unknown): Promise<{ status: number; body: unknown }>;
}

const TIMED_OUT = Symbol("timed out");

interface RunOptions {
  timeoutMs: number;
  now: () => number;
  onFailure?: (name: string, error: unknown) => void;
}

/** Runs one check under the timeout; never throws. */
async function runCheck(name: string, check: HealthCheck, { timeoutMs, onFailure, now }: RunOptions): Promise<HealthCheckReport> {
  const started = now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), timeoutMs);
  });
  let status: HealthCheckStatus;
  try {
    const result = await Promise.race([Promise.resolve().then(check), timeout]);
    if (result === TIMED_OUT) {
      status = "timed out";
      onFailure?.(name, new Error(`check ${name} timed out after ${timeoutMs} ms`));
    } else if (result === false) {
      status = "failed";
      onFailure?.(name, new Error(`check ${name} answered false`));
    } else {
      status = "ok";
    }
  } catch (error) {
    status = "failed";
    onFailure?.(name, error);
  } finally {
    clearTimeout(timer);
  }
  return { status, durationMs: Math.max(0, Math.round(now() - started)) };
}

/** Every check, in parallel; the report a probe and a person both read. */
export async function runHealthChecks(config: HealthConfig): Promise<HealthReport> {
  const options: RunOptions = { timeoutMs: config.timeoutMs, onFailure: config.onFailure, now: config.now ?? Date.now };
  const entries = await Promise.all(
    Object.entries(config.checks).map(async ([name, check]) => [name, await runCheck(name, check, options)] as const),
  );
  return {
    status: entries.every(([, report]) => report.status === "ok") ? "ok" : "error",
    checks: Object.fromEntries(entries),
  };
}

function assertVersion(version: HealthConfig["version"]): void {
  if (typeof version === "function") return;
  if (!version?.name || !version?.version) throw new Error("@12-apps/health: version needs at least a name and a version");
}

function assertChecks(checks: HealthConfig["checks"]): void {
  if (!checks || typeof checks !== "object") {
    throw new Error("@12-apps/health: checks must be an object of named checks ({} for none)");
  }
  for (const [name, check] of Object.entries(checks)) {
    if (typeof check !== "function") throw new Error(`@12-apps/health: check ${name} is not a function`);
  }
}

function assertConfig(config: HealthConfig): void {
  if (!Number.isFinite(config.timeoutMs) || config.timeoutMs <= 0) {
    throw new Error(`@12-apps/health: timeoutMs must be a positive number of milliseconds, got ${config.timeoutMs}`);
  }
  assertVersion(config.version);
  assertChecks(config.checks);
}

/** The version with its absent fields left out, so the body carries no empty values. */
function versionBody(config: HealthConfig): Partial<HealthVersion> {
  const version = typeof config.version === "function" ? config.version() : config.version;
  return Object.fromEntries(Object.entries(version).filter(([, value]) => value !== undefined && value !== ""));
}

/** The package's `createApi*` factory: two public GET routes. */
export function createApiHealth(config: HealthConfig): { routes: HealthRoute[] } {
  assertConfig(config);
  return {
    routes: [
      {
        method: "GET",
        path: "/health",
        kind: "public",
        async handle() {
          const report = await runHealthChecks(config);
          return { status: report.status === "ok" ? 200 : 503, body: report };
        },
      },
      {
        method: "GET",
        path: "/version",
        kind: "public",
        async handle() {
          return { status: 200, body: versionBody(config) };
        },
      },
    ],
  };
}
