/**
 * What the mount hands to the design system's pull: the host's place on the
 * screen, its geometry, its latest handler, and the reload when it names none.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { PT_BR_PULL_TO_REFRESH_MESSAGES } from "../pt-BR";
import { DEFAULT_PULL_GEOMETRY } from "../pull-gesture";
import { PullIndicator } from "../react/pull-indicator";
import { PullToRefresh, type PullToRefreshProps } from "../react/pull-to-refresh";
import { reloadApp } from "../reload";

vi.mock("../reload", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  reloadApp: vi.fn(() => Promise.resolve()),
}));

const always = (): boolean => true;
const never = (): Promise<never> => new Promise(() => undefined);

function Page(props: Partial<PullToRefreshProps>) {
  return (
    <PullToRefresh messages={PT_BR_PULL_TO_REFRESH_MESSAGES} platform={always} {...props}>
      <p>menu</p>
      <div data-pull-refresh="off">rail</div>
    </PullToRefresh>
  );
}

function touch(node: Element, type: string, y?: number): void {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "touches", { value: y === undefined ? [] : [{ clientX: 100, clientY: y }] });
  fireEvent(node, event);
}

/** One whole pull, `travel` px down from where it starts, and the lift. */
async function pull(from: Element, travel: number): Promise<void> {
  await act(async () => {
    touch(from, "touchstart", 10);
    touch(from, "touchmove", 10 + travel);
    touch(from, "touchend");
  });
}

const FAR = 400;
const chip = (): HTMLElement => screen.getByTestId("pull-to-refresh-indicator");

// The gesture's chunk loads once and stays, so every mount below has it at once.
beforeAll(async () => {
  const { unmount } = render(<Page onRefresh={never} />);
  await screen.findByTestId("pull-to-refresh-indicator");
  unmount();
});

beforeEach(() => {
  vi.mocked(reloadApp).mockClear();
});

describe("what PullToRefresh hands to the pull", () => {
  it("places the chip where the host says", () => {
    render(<Page onRefresh={never} offsetTop={56} zIndex={42} />);
    expect(getComputedStyle(chip()).top).toBe("56px");
    expect(getComputedStyle(chip()).zIndex).toBe("42");
  });

  it("arms at the host's own threshold, and rests the chip there while it refreshes", async () => {
    const onRefresh = vi.fn(never);
    render(<Page onRefresh={onRefresh} geometry={{ ...DEFAULT_PULL_GEOMETRY, thresholdPx: 20 }} />);
    await pull(screen.getByText("menu"), 40);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(chip().style.getPropertyValue("--pwa-ptr-y")).toBe("20px");
  });

  it("sits over a drawer and under a dialog, at the top, when the host names no place", () => {
    render(<Page onRefresh={never} />);
    expect(getComputedStyle(chip()).zIndex).toBe("1250");
    expect(getComputedStyle(chip()).top).toBe("0px");
  });

  it("keeps the geometry it was mounted with: a new one moves neither the arming nor the rest", async () => {
    const onRefresh = vi.fn(never);
    const { rerender } = render(<Page onRefresh={onRefresh} />);
    rerender(<Page onRefresh={onRefresh} geometry={{ ...DEFAULT_PULL_GEOMETRY, thresholdPx: 20 }} />);
    await pull(screen.getByText("menu"), 40);
    expect(onRefresh).not.toHaveBeenCalled();
    await pull(screen.getByText("menu"), FAR);
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(chip().style.getPropertyValue("--pwa-ptr-y")).toBe(`${DEFAULT_PULL_GEOMETRY.thresholdPx}px`);
  });

  it("never starts in a region that opted out", async () => {
    const onRefresh = vi.fn(never);
    render(<Page onRefresh={onRefresh} />);
    await pull(screen.getByText("rail"), FAR);
    expect(onRefresh).not.toHaveBeenCalled();
    await pull(screen.getByText("menu"), FAR);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it("reloads the app when the host names nothing", async () => {
    render(<Page />);
    await pull(screen.getByText("menu"), FAR);
    expect(reloadApp).toHaveBeenCalledTimes(1);
  });

  it("runs the handler of the last render, and reports the mount once", async () => {
    const first = vi.fn(never);
    const last = vi.fn(never);
    const onDiagnostic = vi.fn();
    const { rerender } = render(<Page onRefresh={first} onDiagnostic={(message) => onDiagnostic(message)} />);
    rerender(<Page onRefresh={last} onDiagnostic={(message) => onDiagnostic(message)} />);
    await pull(screen.getByText("menu"), FAR);
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
    expect(onDiagnostic.mock.calls).toEqual([["pwa: pull-to-refresh mounted"]]);
  });
});

describe("the platform, when the host names none", () => {
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1";
  const installed = (standalone: boolean): void => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: standalone && query.includes("standalone") }));
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([true, false])("gives the pull to an iPhone only in an installed app (installed: %s)", (standalone) => {
    installed(standalone);
    const onDiagnostic = vi.fn();
    render(<Page onRefresh={never} platform={undefined} onDiagnostic={onDiagnostic} />);
    expect(onDiagnostic.mock.calls).toEqual([
      ["pwa: pull-to-refresh mounted", { enabled: true, supported: standalone }],
    ]);
    expect(screen.queryAllByTestId("pull-to-refresh-indicator")).toHaveLength(standalone ? 1 : 0);
  });
});

describe("PullIndicator", () => {
  it.each([
    ["idle", ""],
    ["pulling", PT_BR_PULL_TO_REFRESH_MESSAGES.pulling],
    ["armed", PT_BR_PULL_TO_REFRESH_MESSAGES.armed],
    ["refreshing", PT_BR_PULL_TO_REFRESH_MESSAGES.refreshing],
  ] as const)("says the %s phase", (phase, said) => {
    render(<PullIndicator phase={phase} messages={PT_BR_PULL_TO_REFRESH_MESSAGES} offsetTop={8} zIndex={9} />);
    expect(chip().textContent).toBe(said);
    expect(chip().dataset.phase).toBe(phase);
    expect(getComputedStyle(chip()).top).toBe("8px");
    expect(getComputedStyle(chip()).zIndex).toBe("9");
  });
});
