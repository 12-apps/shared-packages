// @vitest-environment jsdom
/**
 * FUT-7560 R1 U1 — the bar the CPF moved into (FUT-7528) grew taller than a
 * phone's screen with its keyboard open (444 px in 380), and a bar stuck to
 * the bottom that tall covered every card field at every scroll position. Past
 * `BAR_MAX_SHARE` of the visible screen it is handed `stuck={false}` and scrolls
 * with the page; below it, it sticks as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, screen, waitFor } from "@testing-library/react";

import { BAR_MAX_SHARE, barMayStick } from "../list/bar-fit";
import { onPageStore, renderList, stubClient } from "./list-harness";

/** Every box measures `height` tall; the screen is `viewport` tall. */
function screenOf(viewport: number, height: number): void {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(viewport);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 320, height, top: 0, left: 0, right: 320, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
}

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("the share of the screen the bar may cover and stick", () => {
  it("lets a bar taller than the share go, and keeps one under it", () => {
    expect(BAR_MAX_SHARE).toBe(0.8);
    expect(barMayStick(444, 380)).toBe(false); // 320x380, the keyboard open
    expect(barMayStick(375, 420)).toBe(false); // 390x420
    expect(barMayStick(444, 568)).toBe(true); // 320x568
    expect(barMayStick(375, 844)).toBe(true); // 390x844
    expect(barMayStick(500, 0)).toBe(true); // no layout measured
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
