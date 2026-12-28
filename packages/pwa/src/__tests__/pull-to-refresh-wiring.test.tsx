/**
 * What the mount hands to the design system's pull: the host's place on the
 * screen, its geometry, its latest handler, and the reload when it names none.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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
