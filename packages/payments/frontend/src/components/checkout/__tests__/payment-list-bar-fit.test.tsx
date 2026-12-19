// @vitest-environment jsdom
/**
 * FUT-7560 R1 U1 — the bar the CPF moved into (FUT-7528) grew taller than a
 * phone's screen with its keyboard open (444 px in 380), and a bar stuck to
 * the bottom that tall covered every card field at every scroll position. Past
 * `BAR_MAX_SHARE` of the visible screen it is handed `stuck={false}` and scrolls
 * with the page; below it, it sticks as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, screen, waitFor } from "@testing-library/react";

import { BAR_MAX_SHARE, BAR_RESTICK_SHARE, barMayStick } from "../list/bar-fit";
import { onPageStore, renderList, stubClient } from "./list-harness";

/** Every box measures `height` tall; the screen is `viewport` tall. */
function screenOf(viewport: number, height: number): void {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 320, height, top: 0, left: 0, right: 320, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
}

/** The bar measures whatever `box.height` holds when it is asked: the tests change it. */
const box = { height: 0 };
function liveScreen(viewport: number, height: number): void {
  box.height = height;
  vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 320, height: box.height, top: 0, left: 0, right: 320, bottom: box.height, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect);
}

/** jsdom has no ResizeObserver: this one hands its callbacks to the test. */
const observed: Array<() => void> = [];
class FakeResizeObserver {
  constructor(private readonly callback: () => void) {}
  observe(): void {
    observed.push(this.callback);
  }
  disconnect(): void {
    const at = observed.indexOf(this.callback);
    if (at >= 0) observed.splice(at, 1);
  }
  unobserve(): void {}
}
async function barResized(height: number): Promise<void> {
  box.height = height;
  await act(async () => observed.forEach((callback) => callback()));
}

const scrolled = vi.fn();
const nativeScroll = Element.prototype.scrollIntoView;

beforeEach(() => {
  window.sessionStorage.clear();
  scrolled.mockReset();
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(() => {
  Element.prototype.scrollIntoView = nativeScroll;
  vi.unstubAllGlobals();
  observed.length = 0;
  vi.restoreAllMocks();
  cleanup();
});

/** Something in the bar to hold the focus, as the CPF after Pix or Pagar after the CVV does. */
async function focusInBar(bar: HTMLElement): Promise<HTMLElement> {
  const target = bar.querySelector<HTMLElement>("input, button:not([disabled]), [tabindex]");
  if (!target) throw new Error("nothing focusable in the bar");
  await act(async () => HTMLElement.prototype.focus.call(target));
  await waitFor(() => expect(document.activeElement).toBe(target));
  return target;
}

describe("the share of the screen the bar may cover and stick", () => {
  it("lets a bar taller than the share go, and keeps one under it", () => {
    expect(BAR_MAX_SHARE).toBe(0.8);
    expect(barMayStick(444, 380)).toBe(false); // 320x380, the keyboard open
    expect(barMayStick(375, 420)).toBe(false); // 390x420
    expect(barMayStick(444, 568)).toBe(true); // 320x568
    expect(barMayStick(375, 844)).toBe(true); // 390x844
    expect(barMayStick(500, 0)).toBe(true); // no layout measured
  });

  it("asks a bar that scrolls with the page to come back well under the line before it sticks again", () => {
    expect(BAR_RESTICK_SHARE).toBeLessThan(BAR_MAX_SHARE);
    expect(barMayStick(390, 500)).toBe(true); // sticking: under 80%
    expect(barMayStick(390, 500, false)).toBe(false); // in the flow: not under 72% yet
    expect(barMayStick(350, 500, false)).toBe(true);
  });
});

describe("the phone's bar against the screen (FUT-7560 R1 U1)", () => {
  it("scrolls with the page when it is taller than the screen allows — the card fields above it can be reached", async () => {
    screenOf(380, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("sticks to the bottom while it leaves the screen room", async () => {
    screenOf(844, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
  });
});

describe("the bar measured again after the page has loaded (FUT-7560 R2-1)", () => {
  it("lets go when the keyboard opens and only the visual viewport shrinks", async () => {
    liveScreen(844, 375);
    const visual = Object.assign(new EventTarget(), { height: 844 });
    vi.stubGlobal("visualViewport", visual);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    visual.height = 380;
    await act(async () => visual.dispatchEvent(new Event("resize")));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("lets go when the window itself gets shorter", async () => {
    let viewport = 844;
    liveScreen(844, 375);
    vi.spyOn(window, "innerHeight", "get").mockImplementation(() => viewport);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    viewport = 380;
    await act(async () => window.dispatchEvent(new Event("resize")));
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("lets go when the bar itself grows past the share — the CPF block opening in it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
  });

  it("does not stick again on a small shrink near the line — typing in it never flaps the bar", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await barResized(390); // under 80% of 500, not under 72%
    expect(getComputedStyle(bar).position).toBe("static");
    await barResized(350);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
  });
});

describe("the focus in the bar once the bar has moved (FUT-7560 R2 U2-1, U2-2)", () => {
  it("brings the focus back into view when the bar drops into the page flow under it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    const focused = await focusInBar(bar);
    const before = scrolled.mock.calls.length;
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await waitFor(() => expect(scrolled.mock.contexts.slice(before)).toContain(focused));
    expect(scrolled.mock.calls.at(-1)?.[0]).toEqual({ block: "nearest" });
  });

  it("brings the focus back into view when the bar in the flow changes height under it", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(380, 444);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    const focused = await focusInBar(bar);
    const before = scrolled.mock.calls.length;
    await barResized(423);
    await waitFor(() => expect(scrolled.mock.contexts.slice(before)).toContain(focused));
  });

  it("leaves the page alone when the focus is not in the bar", async () => {
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    liveScreen(500, 375);
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    const bar = await screen.findByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    const before = scrolled.mock.calls.length;
    await barResized(444);
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    expect(scrolled.mock.calls.length).toBe(before);
  });
});
