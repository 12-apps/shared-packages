/**
 * `reportError` (FUT-6487): a caught, unexpected error reaches the reporter at
 * `error` level, with its detail scrubbed, held until the SDK is up like a
 * warning, and never marked as the route boundary's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scope = vi.hoisted(() => ({ setTag: vi.fn(), setContext: vi.fn(), setLevel: vi.fn() }));

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  getClient: vi.fn(() => undefined as unknown),
  setTag: vi.fn(),
  captureMessage: vi.fn(),
  withScope: vi.fn((callback: (current: unknown) => void) => callback(scope)),
  withStreamedSpan: vi.fn((callback: unknown) => callback),
  addIntegration: vi.fn(),
  spanStreamingIntegration: vi.fn(() => ({ name: "SpanStreaming" })),
  browserTracingIntegration: vi.fn(() => ({ name: "BrowserTracing" })),
}));

vi.mock("@sentry/react", () => sentry);

import { SOURCE_TAG } from "../noise";
import { reportError, resetObservabilityForTests, setQuietWindowForTests, startObservability } from "../index";

function serveConfig(dsn: string): void {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response(JSON.stringify({ data: { dsn, environment: "prd", release: "" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );
}

/** The SDK answers `getClient()` once `init` has run, as the real one does. */
function clientAfterInit(): void {
  sentry.init.mockImplementationOnce(() => {
    sentry.getClient.mockReturnValue({ getOptions: () => ({}) });
  });
}

const DSN = "https://k@o1.ingest.sentry.io/7";

beforeEach(() => {
  resetObservabilityForTests();
  setQuietWindowForTests({ quietMs: 0, capMs: 0 });
  for (const fn of [sentry.init, sentry.captureException, sentry.captureMessage, sentry.setTag]) fn.mockClear();
  for (const fn of [scope.setTag, scope.setContext, scope.setLevel]) fn.mockClear();
  sentry.getClient.mockReturnValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetObservabilityForTests();
  setQuietWindowForTests(null);
});

describe("reportError", () => {
  it("sends a caught Error at error level, with its detail scrubbed", async () => {
    serveConfig(DSN);
    clientAfterInit();
    await startObservability("storefront");
    const failure = new Error("upstream 502");

    reportError(failure, { operation: "PUT shifts/own", status: 502, email: "a@b.c" });

    expect(scope.setLevel).toHaveBeenCalledWith("error");
    expect(sentry.captureException).toHaveBeenCalledWith(failure);
    const [name, detail] = scope.setContext.mock.calls[0] as [string, Record<string, unknown>];
    expect(name).toBe("detail");
    expect(detail).toMatchObject({ operation: "PUT shifts/own", status: 502 });
    expect(detail.email).not.toBe("a@b.c");
    // Not the boundary's: the stale-chunk rule must treat it as any report.
    expect(scope.setTag).not.toHaveBeenCalledWith(SOURCE_TAG, expect.anything());
  });

  it("sends a value that is not an Error as a message, at error level", async () => {
    serveConfig(DSN);
    clientAfterInit();
    await startObservability("admin");

    reportError("socket closed");

    expect(scope.setLevel).toHaveBeenCalledWith("error");
    expect(sentry.captureMessage).toHaveBeenCalledWith("socket closed");
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("holds a report made before the SDK is up, then sends it", async () => {
    serveConfig(DSN);
    clientAfterInit();
    const booting = startObservability("admin");
    const failure = new TypeError("Failed to fetch");

    reportError(failure, { operation: "PUT shifts/own" });
    expect(sentry.captureException).not.toHaveBeenCalled();

    await booting;
    expect(sentry.captureException).toHaveBeenCalledWith(failure);
    expect(scope.setLevel).toHaveBeenCalledWith("error");
    expect(scope.setContext).toHaveBeenCalledWith("detail", { operation: "PUT shifts/own" });
  });

  it("drops it when reporting turns out to be off", async () => {
    serveConfig("");
    const booting = startObservability("admin");
    reportError(new Error("lost"));
    await booting;
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });
});
