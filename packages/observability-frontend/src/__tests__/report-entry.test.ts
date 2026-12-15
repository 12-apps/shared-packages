/**
 * `@12-apps/observability-frontend/report` (FUT-6996): `reportError` from an
 * entry a module on every device may import.
 *
 * The web build IS the root's `reportError` (same Sentry path); the
 * `react-native` build calls the reporter the host bound and does nothing
 * until one is bound; an unbound port is today's behaviour on both; and the
 * native build's closure reaches no package and no browser global.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scope = vi.hoisted(() => ({ setTag: vi.fn(), setContext: vi.fn(), setLevel: vi.fn() }));

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  getClient: vi.fn(() => undefined as unknown),
  setTag: vi.fn(),
  captureMessage: vi.fn(),
  withScope: vi.fn((callback: (current: unknown) => void) => callback(scope)),
}));

vi.mock("@sentry/react", () => sentry);

import * as root from "../index";
import * as web from "../report";
import * as native from "../report.native";

const DSN = "https://k@o1.ingest.sentry.io/7";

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

/** Reporting on, as `startObservability` leaves it once the SDK answers `getClient()`. */
async function sentryUp(): Promise<void> {
  serveConfig(DSN);
  sentry.init.mockImplementationOnce(() => {
    sentry.getClient.mockReturnValue({ getOptions: () => ({}) });
  });
  await root.startObservability("admin");
}

beforeEach(() => {
  root.resetObservabilityForTests();
  root.setQuietWindowForTests({ quietMs: 0, capMs: 0 });
  for (const fn of [sentry.init, sentry.captureException, sentry.captureMessage]) fn.mockClear();
  for (const fn of [scope.setContext, scope.setLevel]) fn.mockClear();
  sentry.getClient.mockReturnValue(undefined);
});

afterEach(() => {
  web.bindErrorReporter(null);
  vi.unstubAllGlobals();
  root.resetObservabilityForTests();
  root.setQuietWindowForTests(null);
});

describe("the web build of ./report", () => {
  it("is the root's very reportError", () => {
    expect(web.reportError).toBe(root.reportError);
  });

  it("exports the same runtime names as the native build", () => {
    expect(Object.keys(web).sort()).toEqual(["bindErrorReporter", "reportError"]);
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
    expect(native.bindErrorReporter).toBe(web.bindErrorReporter);
  });

  it("unbound, sends a caught error to Sentry at error level as before", async () => {
    await sentryUp();
    const failure = new Error("upstream 502");

    web.reportError(failure, { operation: "GET devices", status: 502 });

    expect(scope.setLevel).toHaveBeenCalledWith("error");
    expect(sentry.captureException).toHaveBeenCalledWith(failure);
    expect(scope.setContext).toHaveBeenCalledWith("detail", { operation: "GET devices", status: 502 });
  });

  it("bound, hands the error to the host's reporter instead, through the root entry too", async () => {
    await sentryUp();
    const reporter = vi.fn();
    web.bindErrorReporter(reporter);
    const failure = new Error("upstream 502");

    root.reportError(failure, { operation: "GET devices" });

    expect(reporter).toHaveBeenCalledWith(failure, { operation: "GET devices" });
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("unbinding with null restores the Sentry path", async () => {
    await sentryUp();
    const reporter = vi.fn();
    web.bindErrorReporter(reporter);
    web.bindErrorReporter(null);

    web.reportError("socket closed");

    expect(reporter).not.toHaveBeenCalled();
    expect(sentry.captureMessage).toHaveBeenCalledWith("socket closed");
  });
});

describe("the react-native build of ./report", () => {
  it("does nothing, and throws nothing, until a reporter is bound", () => {
    expect(() => native.reportError(new Error("offline"), { operation: "GET devices" })).not.toThrow();
    expect(sentry.captureException).not.toHaveBeenCalled();
    expect(sentry.captureMessage).not.toHaveBeenCalled();
  });

  it("calls the bound reporter with the error and the detail as given", () => {
    const reporter = vi.fn();
    native.bindErrorReporter(reporter);
    const failure = new TypeError("Network request failed");

    native.reportError(failure, { operation: "PUT install-session", email: "a@b.c" });
    native.reportError("plain");

    expect(reporter).toHaveBeenNthCalledWith(1, failure, { operation: "PUT install-session", email: "a@b.c" });
    expect(reporter).toHaveBeenNthCalledWith(2, "plain", undefined);
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("stops calling it once unbound", () => {
    const reporter = vi.fn();
    native.bindErrorReporter(reporter);
    native.bindErrorReporter(null);
    native.reportError(new Error("late"));
    expect(reporter).not.toHaveBeenCalled();
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files (its sources and package.json) and never write: the
   assertion IS about what is on disk, so a mocked filesystem would prove
   nothing. */

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Every module reached from `file` through relative imports, and every bare specifier. */
function closure(file: string, seen = new Set<string>(), bare = new Set<string>()): { files: Set<string>; bare: Set<string> } {
  if (seen.has(file)) return { files: seen, bare };
  seen.add(file);
  for (const match of readFileSync(file, "utf8").matchAll(/\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g)) {
    const spec = match[1] ?? "";
    if (!spec.startsWith(".")) {
      bare.add(spec);
      continue;
    }
    const stem = join(dirname(file), spec);
    const next = [".ts", ".tsx", "/index.ts"].map((ext) => stem + ext).find((p) => existsSync(p));
    if (next) closure(next, seen, bare);
  }
  return { files: seen, bare };
}

describe("what the react-native build of ./report reaches", () => {
  const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as {
    exports: Record<string, string | Record<string, string>>;
  };

  it("declares a react-native condition, first, and a default that is the web build", () => {
    const entry = pkg.exports["./report"];
    expect(entry).toEqual({ "react-native": "./src/report.native.ts", default: "./src/report.ts" });
    expect(Object.keys(entry as Record<string, string>)[0]).toBe("react-native");
  });

  it("reaches the port alone: no package, no browser global", () => {
    const reached = closure(join(pkgRoot, "src/report.native.ts"));
    expect([...reached.bare]).toEqual([]);
    const files = [...reached.files].map((f) => f.slice(pkgRoot.length + 1)).sort();
    expect(files).toEqual(["src/report-port.ts", "src/report.native.ts"]);
    for (const file of reached.files) {
      const code = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code).not.toMatch(/\b(window|document|navigator|location|localStorage|sessionStorage|globalThis)\b/);
    }
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
