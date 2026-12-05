import { describe, expect, it, vi } from "vitest";

import { createApiHealth, runHealthChecks, type HealthConfig } from "../index";

const VERSION = { name: "web", version: "1.4.0", revision: "0eb72b38", builtAt: "2026-12-05T00:17:08Z", environment: "qa" };

function routes(config: Partial<HealthConfig> = {}) {
  const { routes: list } = createApiHealth({ version: VERSION, checks: {}, timeoutMs: 1000, ...config });
  const find = (path: string) => list.find((r) => r.path === path)!;
  return { health: find("/health"), version: find("/version"), list };
}

describe("GET /health", () => {
  it("answers 200 with no checks: the process answers, and that is all it claims", async () => {
    const { health } = routes();
    expect(await health.handle({})).toEqual({ status: 200, body: { status: "ok", checks: {} } });
  });

  it("answers 200 when every check passes, naming each with its duration", async () => {
    // The clock reads 0 when each check starts and 12 when it ends.
    const ticks = [0, 0, 12, 12];
    const { health } = routes({
      now: () => ticks.shift() ?? 12,
      checks: { db: async () => "row", cache: () => "PONG" },
    });
    const answer = await health.handle({});
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      status: "ok",
      checks: { db: { status: "ok", durationMs: 12 }, cache: { status: "ok", durationMs: 12 } },
    });
  });

  it("answers 503 when a check throws or answers false, and never puts the error's message in the body", async () => {
    const onFailure = vi.fn();
    const { health } = routes({
      onFailure,
      checks: {
        db: async () => {
          throw new Error("connect ECONNREFUSED 10.0.0.7:5432 as user app");
        },
        queue: () => false,
        cache: () => undefined,
      },
    });
    const answer = await health.handle({});
    expect(answer.status).toBe(503);
    expect(answer.body).toMatchObject({
      status: "error",
      checks: { db: { status: "failed" }, queue: { status: "failed" }, cache: { status: "ok" } },
    });
    expect(JSON.stringify(answer.body)).not.toContain("ECONNREFUSED");
    expect(onFailure).toHaveBeenCalledWith("db", expect.objectContaining({ message: expect.stringContaining("ECONNREFUSED") }));
    expect(onFailure).toHaveBeenCalledWith("queue", expect.any(Error));
    expect(onFailure).toHaveBeenCalledTimes(2);
  });

  it("counts a check that outlasts the timeout as timed out, without waiting for it", async () => {
    vi.useFakeTimers();
    try {
      const onFailure = vi.fn();
      const report = runHealthChecks({
        version: VERSION,
        timeoutMs: 50,
        onFailure,
        checks: { slow: () => new Promise(() => {}), fast: () => true },
      });
      await vi.advanceTimersByTimeAsync(50);
      const result = await report;
      expect(result.status).toBe("error");
      expect(result.checks.slow?.status).toBe("timed out");
      expect(result.checks.fast?.status).toBe("ok");
      expect(onFailure).toHaveBeenCalledWith("slow", expect.objectContaining({ message: "check slow timed out after 50 ms" }));
    } finally {
      vi.useRealTimers();
    }
  });

  it("runs the checks in parallel, not one after another", async () => {
    const started: string[] = [];
    const release: Array<() => void> = [];
    const pending = (name: string) => () =>
      new Promise<void>((resolve) => {
        started.push(name);
        release.push(resolve);
      });
    const report = runHealthChecks({ version: VERSION, timeoutMs: 1000, checks: { a: pending("a"), b: pending("b") } });
    await vi.waitFor(() => expect(started).toEqual(["a", "b"]));
    for (const resolve of release) resolve();
    expect((await report).status).toBe("ok");
  });
});

describe("GET /version", () => {
  it("answers the build, leaving out what the host did not supply", async () => {
    expect(await routes().version.handle({})).toEqual({ status: 200, body: VERSION });
    const bare = routes({ version: { name: "web", version: "1.4.0", revision: undefined, builtAt: "" } });
    expect(await bare.version.handle({})).toEqual({ status: 200, body: { name: "web", version: "1.4.0" } });
  });

  it("reads a version function on every request", async () => {
    let version = "1.0.0";
    const { version: route } = routes({ version: () => ({ name: "web", version }) });
    expect((await route.handle({})).body).toEqual({ name: "web", version: "1.0.0" });
    version = "1.0.1";
    expect((await route.handle({})).body).toEqual({ name: "web", version: "1.0.1" });
  });
});

describe("createApiHealth", () => {
  it("serves two public GET routes, so a probe needs no session", () => {
    expect(routes().list.map(({ method, path, kind }) => ({ method, path, kind }))).toEqual([
      { method: "GET", path: "/health", kind: "public" },
      { method: "GET", path: "/version", kind: "public" },
    ]);
  });

  it("refuses a config it cannot serve, at mount time rather than on the first probe", () => {
    expect(() => routes({ timeoutMs: 0 })).toThrow(/timeoutMs/);
    expect(() => routes({ version: { name: "", version: "1" } })).toThrow(/version needs/);
    expect(() => routes({ checks: { db: "select 1" as never } })).toThrow(/check db is not a function/);
    expect(() => createApiHealth({ version: VERSION, timeoutMs: 1000 } as HealthConfig)).toThrow(/checks must be/);
  });
});
