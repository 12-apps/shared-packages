/**
 * Where a crashed route's report goes when the host configures nothing, and
 * what happens when the reporter fails too (FUT-7307). The boundary's mechanics
 * are in `route-error-boundary.test.tsx`; every case there names its `onCrash`.
 */
import { render, screen } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { adoptSdkForTests, resetObservabilityForTests } from "../index";
import * as web from "../react/error-boundary";
import * as native from "../react/error-boundary.native";

const logged = vi.fn();

function BadPage(): JSX.Element {
  throw new Error("chunk exploded");
}

beforeEach(() => {
  logged.mockClear();
  vi.spyOn(console, "error").mockImplementation(logged);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetObservabilityForTests();
});

describe("a crashed route's report", () => {
  it("reaches the adopted SDK on the web when the host names no onCrash", () => {
    const captureException = vi.fn();
    const setTag = vi.fn();
    adoptSdkForTests({
      getClient: () => ({}),
      withScope: (fill: (scope: unknown) => void) => fill({ setTag, setContext: vi.fn() }),
      captureException,
    });
    const Boundary = web.createRouteErrorBoundary({ fallback: () => <p>crashed</p> });
    render(
      <Boundary resetKey="a">
        <BadPage />
      </Boundary>,
    );
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[0]).toMatchObject({ message: "chunk exploded" });
    expect(setTag).toHaveBeenCalledWith("error.source", "route-boundary");
  });

  it.each([
    ["the web", web],
    ["React Native", native],
  ])("keeps the fallback on screen on %s when the reporter throws, and prints why", (_name, build) => {
    const failure = new Error("reporter down");
    const Boundary = build.createRouteErrorBoundary({
      fallback: () => <p>crashed</p>,
      onCrash: () => {
        throw failure;
      },
    });
    render(
      <Boundary resetKey="a">
        <BadPage />
      </Boundary>,
    );
    expect(screen.getByText("crashed")).toBeDefined();
    expect(logged).toHaveBeenCalledWith("[route] crash reporter failed", failure);
  });
});
