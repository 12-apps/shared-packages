/**
 * `@12-apps/observability-frontend/react` under the `react-native` condition
 * (FUT-7307): the web's route error boundary, with the two differences an app
 * has. A crash goes to the reporter the host bound, and `reload` mounts the
 * route again, because an app has no document to load again.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect, useState, type JSX } from "react";
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import * as native from "../react/index.native";
import type * as web from "../react/index";
import { bindErrorReporter } from "../report.native";

function fallback({ error, reload, reset }: native.RouteCrashFallbackProps): JSX.Element {
  return (
    <div data-testid="crash">
      <span>{error.message}</span>
      <button type="button" onClick={reload}>
        reload
      </button>
      <button type="button" onClick={reset}>
        reset
      </button>
    </div>
  );
}

/** A route that crashes on demand, and counts what it did since it was mounted. */
function makeRoute(): { Route: () => JSX.Element; mounts: ReturnType<typeof vi.fn>; repair: () => void } {
  const mounts = vi.fn();
  const route = { broken: true };
  function Route(): JSX.Element {
    const [taps, setTaps] = useState(0);
    useEffect(() => {
      mounts();
    }, []);
    if (route.broken && taps === 2) throw new Error("render failed");
    return (
      <button type="button" onClick={() => setTaps(taps + 1)}>
        {`taps ${String(taps)}`}
      </button>
    );
  }
  return { Route, mounts, repair: () => (route.broken = false) };
}

function crash(): void {
  fireEvent.click(screen.getByText("taps 0"));
  fireEvent.click(screen.getByText("taps 1"));
  expect(screen.getByTestId("crash")).toBeDefined();
}

beforeEach(() => {
  // React logs the caught error itself, and the boundary adds its own line.
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  bindErrorReporter(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a route that crashes in an app", () => {
  it("is reported to the reporter the host bound, as the boundary's, with its component stack", () => {
    const reporter = vi.fn();
    bindErrorReporter(reporter);
    const { Route } = makeRoute();
    const Boundary = native.createRouteErrorBoundary({ fallback });
    render(
      <Boundary resetKey="a">
        <Route />
      </Boundary>,
    );
    crash();

    expect(reporter).toHaveBeenCalledOnce();
    expect(reporter.mock.calls[0]?.[0]).toMatchObject({ message: "render failed" });
    expect(reporter.mock.calls[0]?.[1]).toMatchObject({
      level: "error",
      tags: { "error.source": "route-boundary" },
      componentStack: expect.stringContaining("Route"),
    });
  });

  it("still draws the fallback when no reporter is bound", () => {
    const { Route } = makeRoute();
    const Boundary = native.createRouteErrorBoundary({ fallback });
    render(
      <Boundary resetKey="a">
        <Route />
      </Boundary>,
    );
    crash();
    expect(screen.getByText("render failed")).toBeDefined();
  });

  it("goes to the host's onCrash instead, when it names one", () => {
    const reporter = vi.fn();
    bindErrorReporter(reporter);
    const onCrash = vi.fn();
    const { Route } = makeRoute();
    const Boundary = native.createRouteErrorBoundary({ fallback, onCrash });
    render(
      <Boundary resetKey="a">
        <Route />
      </Boundary>,
    );
    crash();
    expect(onCrash).toHaveBeenCalledOnce();
    expect(reporter).not.toHaveBeenCalled();
  });

  it("starts over when the fallback reloads: mounted again, from its first state, with no document touched", () => {
    // An app has no `location` at all, so reading it would throw there.
    vi.stubGlobal("location", undefined);
    const { Route, mounts, repair } = makeRoute();
    const Boundary = native.createRouteErrorBoundary({ fallback });
    render(
      <Boundary resetKey="a">
        <Route />
      </Boundary>,
    );
    crash();
    expect(mounts).toHaveBeenCalledOnce();

    repair();
    fireEvent.click(screen.getByText("reload"));
    expect(screen.queryAllByTestId("crash")).toHaveLength(0);
    expect(screen.getByText("taps 0")).toBeDefined();
    expect(mounts).toHaveBeenCalledTimes(2);
  });

  it("clears when the person goes to another route", () => {
    const { Route } = makeRoute();
    const Boundary = native.createRouteErrorBoundary({ fallback });
    const { rerender } = render(
      <Boundary resetKey="a">
        <Route />
      </Boundary>,
    );
    crash();
    rerender(
      <Boundary resetKey="b">
        <p>another route</p>
      </Boundary>,
    );
    expect(screen.getByText("another route")).toBeDefined();
  });
});

/* eslint-disable test-flakiness/no-unmocked-fs -- these read the package's own
   committed files and never write: the assertion IS about what is on disk. */
const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Every file of the package the entry reaches, and every other module it names. */
function closure(entry: string): { files: string[]; modules: string[] } {
  const files = new Set<string>();
  const modules = new Set<string>();
  const visit = (file: string): void => {
    if (files.has(file)) return;
    files.add(file);
    const text = readFileSync(file, "utf8");
    for (const [, name = ""] of text.matchAll(/\b(?:from|import)\s*\(?\s*["']([^"'\n]+)["']/g)) {
      if (!name.startsWith(".")) {
        modules.add(name);
        continue;
      }
      const base = resolve(dirname(file), name);
      const found = [".ts", ".tsx", "/index.ts"].map((end) => base + end).find((path) => existsSync(path));
      expect(found, `${name} from ${file}`).toBeDefined();
      visit(found ?? "");
    }
  };
  visit(entry);
  return { files: [...files].map((file) => file.slice(pkgRoot.length + 1)), modules: [...modules] };
}

describe("the entry", () => {
  it("names the native build first in the exports map, and the web's for everyone else", () => {
    const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")) as { exports: Record<string, unknown> };
    expect(Object.entries(pkg.exports["./react"] as object)).toEqual([
      ["react-native", "./src/react/index.native.ts"],
      ["default", "./src/react/index.ts"],
    ]);
  });

  it("has the web's boundary, name and type, and not the browser's self-check page", () => {
    expect(Object.keys(native)).toEqual(["createRouteErrorBoundary"]);
    expectTypeOf<typeof native.createRouteErrorBoundary>().toEqualTypeOf<typeof web.createRouteErrorBoundary>();
  });

  it("reaches React alone, and no file of the web build", () => {
    const { files, modules } = closure(join(pkgRoot, "src/react/index.native.ts"));
    expect(modules).toEqual(["react"]);
    expect(files).toContain("src/index.native.ts");
    for (const web of ["src/index.ts", "src/report.ts", "src/react/index.ts", "src/react/error-boundary.tsx"]) {
      expect(files).not.toContain(web);
    }
  });
});
/* eslint-enable test-flakiness/no-unmocked-fs */
