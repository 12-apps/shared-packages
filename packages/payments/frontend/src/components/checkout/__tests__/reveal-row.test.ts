// @vitest-environment jsdom
/**
 * FUT-4416 UI review: a row the buyer opens on a phone is scrolled clear of
 * the pinned bar as measured. jsdom has no layout, so the measuring is tested
 * on boxes, and `revealRow` on a stubbed `getBoundingClientRect`.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { waitFor } from "@testing-library/react";

import { ROW_TO_BAR_GAP, SETTLE_MS, barClearance, keepClearOfBar, revealRow, type RowBox, type SettleDeps } from "../list/reveal-row";

// A test that fails before its own cleanup must not leave a `list-pay-bar` for the next one to find.
afterEach(() => document.body.replaceChildren());

const ROW: RowBox = { top: 400, bottom: 540, left: 16, right: 374 };

describe("barClearance", () => {
  it("is the height the bar hides at the bottom of the screen", () => {
    expect(barClearance(ROW, { top: 508, bottom: 844, left: 0, right: 390 }, 844)).toBe(336);
  });

  it("follows the bar as it grows", () => {
    expect(barClearance(ROW, { top: 318, bottom: 844, left: 0, right: 390 }, 844)).toBe(526);
  });

  it("is 0 with no bar", () => {
    expect(barClearance(ROW, null, 844)).toBe(0);
  });

  it("is 0 for a bar beside the row (the computer's column)", () => {
    expect(barClearance({ top: 400, bottom: 540, left: 24, right: 760 }, { top: 120, bottom: 700, left: 800, right: 1256 }, 800)).toBe(0);
  });

  it("is 0 for a bar below the screen", () => {
    expect(barClearance(ROW, { top: 900, bottom: 1200, left: 0, right: 390 }, 844)).toBe(0);
  });

  it("never counts more than the screen for a bar whose top is above it", () => {
    expect(barClearance(ROW, { top: -20, bottom: 844, left: 0, right: 390 }, 844)).toBe(844);
  });
});

describe("revealRow", () => {
  it("scrolls the row to the nearest edge, its bottom clear of the measured bar, and restores its margin", () => {
    // The row and the bar in a container of the test's own: the bar is found
    // through the row's document, so it is queried there and the container
    // is removed afterwards.
    const container = document.createElement("div");
    const row = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("data-testid", "list-pay-bar");
    container.append(row, bar);
    document.body.append(container);
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ ...ROW, x: 16, y: 400, width: 358, height: 140, toJSON: () => ({}) });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 508, bottom: 844, left: 0, right: 390, x: 0, y: 508, width: 390, height: 336, toJSON: () => ({}) });
    const marginsAtScroll: string[] = [];
    const scroll = vi.fn(() => {
      marginsAtScroll.push(row.style.scrollMarginBottom);
    });
    Object.defineProperty(row, "scrollIntoView", { value: scroll });
    // A 390×844 phone: the bar's top at 508 hides its bottom 336px.
    revealRow(row, { viewportHeight: 844 });
    expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
    expect(marginsAtScroll).toEqual([`${336 + ROW_TO_BAR_GAP}px`]);
    expect(row.style.scrollMarginBottom).toBe("");
    container.remove();
  });

  it("puts a row taller than the room above the bar at the top of the screen", () => {
    const container = document.createElement("div");
    const row = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("data-testid", "list-pay-bar");
    container.append(row, bar);
    document.body.append(container);
    // A 320×640 phone: 208px of row, and the bar's top at 192.
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ top: 300, bottom: 508, left: 16, right: 304, x: 16, y: 300, width: 288, height: 208, toJSON: () => ({}) });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 192, bottom: 640, left: 0, right: 320, x: 0, y: 192, width: 320, height: 448, toJSON: () => ({}) });
    const scroll = vi.fn();
    Object.defineProperty(row, "scrollIntoView", { value: scroll });
    revealRow(row, { viewportHeight: 640 });
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
    expect(row.style.scrollMarginBottom).toBe("");
    container.remove();
  });

  it("puts a row whose top is above the screen at the top of the screen, even one that fits above the bar (FUT-7610 R5)", () => {
    const container = document.createElement("div");
    const row = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("data-testid", "list-pay-bar");
    container.append(row, bar);
    document.body.append(container);
    // A 320×568 phone, the bar's top at 327: a 315px row the bar's nudge chose from far below it.
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ top: -480, bottom: -165, left: 16, right: 304, x: 16, y: -480, width: 288, height: 315, toJSON: () => ({}) });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 327, bottom: 568, left: 0, right: 320, x: 0, y: 327, width: 320, height: 241, toJSON: () => ({}) });
    const scroll = vi.fn();
    Object.defineProperty(row, "scrollIntoView", { value: scroll });
    revealRow(row, { viewportHeight: 568 });
    expect(scroll).toHaveBeenCalledWith({ block: "start" });
    expect(row.style.scrollMarginBottom).toBe("");
    container.remove();
  });

  it("does nothing where there is no layout to scroll", () => {
    const row = document.createElement("div");
    Object.defineProperty(row, "scrollIntoView", { value: undefined });
    expect(() => revealRow(row, { viewportHeight: 844 })).not.toThrow();
  });

  it("does nothing for a row with no box, as in jsdom, whatever the frame timing", () => {
    const row = document.createElement("div");
    const scroll = vi.fn();
    Object.defineProperty(row, "scrollIntoView", { value: scroll });
    revealRow(row, { viewportHeight: 844 });
    expect(scroll).not.toHaveBeenCalled();
  });
});

/**
 * FUT-7620: the focus in the bar is brought back after the row only when the
 * choice itself put it there (the CPF after Pix). A CPF the buyer left focused
 * before tapping "Cartão de crédito" (iOS keeps the focus in the field on a
 * tap) is not the row's: scrolling back to it took the row off the screen.
 */
describe("revealRow and the focus in the bar", () => {
  /** A row above a bar whose CPF holds the focus; `order` lists what was scrolled. */
  async function scene() {
    const holder = document.createElement("div");
    const row = document.createElement("div");
    const bar = document.createElement("div");
    const cpf = document.createElement("input");
    bar.setAttribute("data-testid", "list-pay-bar");
    bar.append(cpf);
    holder.append(row, bar);
    document.body.append(holder);
    vi.spyOn(row, "getBoundingClientRect").mockReturnValue({ ...ROW, x: 16, y: 400, width: 358, height: 140, toJSON: () => ({}) });
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 508, bottom: 844, left: 0, right: 390, x: 0, y: 508, width: 390, height: 336, toJSON: () => ({}) });
    vi.spyOn(cpf, "getBoundingClientRect").mockReturnValue({ top: 560, bottom: 600, left: 16, right: 374, x: 16, y: 560, width: 358, height: 40, toJSON: () => ({}) });
    const order: string[] = [];
    Object.defineProperty(row, "scrollIntoView", { value: vi.fn(() => order.push("row")) });
    Object.defineProperty(cpf, "scrollIntoView", { value: vi.fn(() => order.push("cpf")) });
    HTMLElement.prototype.focus.call(cpf);
    await waitFor(() => expect(document.activeElement).toBe(cpf));
    return { row, order, done: () => holder.remove() };
  }

  it("leaves the row the last scroll when the choice did not ask for the bar's focus", async () => {
    const { row, order, done } = await scene();
    revealRow(row, { viewportHeight: 844 });
    revealRow(row, { viewportHeight: 844, focusAsked: false });
    expect(order).toEqual(["row", "row"]);
    done();
  });

  it("brings the focused field back last when the choice put the buyer there", async () => {
    const { row, order, done } = await scene();
    revealRow(row, { viewportHeight: 844, focusAsked: true });
    expect(order).toEqual(["row", "cpf"]);
    done();
  });
});

/**
 * The bar grows a render or more after the press (the host's nudges arrive
 * through its own state): the row is revealed again on each size the bar
 * takes, until the buyer scrolls or the settle window ends.
 */
describe("keepClearOfBar", () => {
  /** A fake browser: the observer, the timer and the buyer's scroll are fired by the test. */
  function fakeDeps() {
    const resized: (() => void)[] = [];
    const timers: { ms: number; done: () => void }[] = [];
    const scrolls: (() => void)[] = [];
    const observed: Element[][] = [];
    const ended = { observer: 0, timer: 0, scroll: 0 };
    const deps: SettleDeps = {
      observe: (targets, onResize) => {
        observed.push([...targets]);
        resized.push(onResize);
        return () => { ended.observer += 1; };
      },
      after: (ms, done) => {
        timers.push({ ms, done });
        return () => { ended.timer += 1; };
      },
      onUserScroll: (scrolled) => {
        scrolls.push(scrolled);
        return () => { ended.scroll += 1; };
      },
    };
    return { deps, resized, timers, scrolls, observed, ended };
  }

  function rowAndBar() {
    const container = document.createElement("div");
    const row = document.createElement("div");
    const bar = document.createElement("div");
    bar.setAttribute("data-testid", "list-pay-bar");
    container.append(row, bar);
    document.body.append(container);
    return { row, bar, release: () => container.remove() };
  }

  it("reveals at once, observes the row and the bar, and reveals again on each resize", () => {
    const { row, bar, release } = rowAndBar();
    const fake = fakeDeps();
    const reveal = vi.fn();
    keepClearOfBar(row, reveal, fake.deps);
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(fake.observed).toEqual([[row, bar]]);
    fake.resized[0]!();
    fake.resized[0]!();
    expect(reveal).toHaveBeenCalledTimes(3);
    release();
  });

  it("stops after the settle window: a later resize reveals nothing, and everything is released", () => {
    const { row, release } = rowAndBar();
    const fake = fakeDeps();
    const reveal = vi.fn();
    keepClearOfBar(row, reveal, fake.deps);
    expect(fake.timers.map((timer) => timer.ms)).toEqual([SETTLE_MS]);
    fake.timers[0]!.done();
    fake.resized[0]!();
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(fake.ended).toEqual({ observer: 1, timer: 1, scroll: 1 });
    release();
  });

  it("stops on the buyer's own scroll, never fighting it", () => {
    const { row, release } = rowAndBar();
    const fake = fakeDeps();
    const reveal = vi.fn();
    keepClearOfBar(row, reveal, fake.deps);
    fake.scrolls[0]!();
    fake.resized[0]!();
    expect(reveal).toHaveBeenCalledTimes(1);
    expect(fake.ended).toEqual({ observer: 1, timer: 1, scroll: 1 });
    release();
  });

  it("the returned stop releases everything once, however often it is called", () => {
    const { row, release } = rowAndBar();
    const fake = fakeDeps();
    const stop = keepClearOfBar(row, vi.fn(), fake.deps);
    stop();
    stop();
    fake.timers[0]!.done();
    expect(fake.ended).toEqual({ observer: 1, timer: 1, scroll: 1 });
    release();
  });

  it("checks the row against the bar at each scroll end and at the settle's end, scrolling at once what it still covers (FUT-7610 R4)", () => {
    const { row, bar, release } = rowAndBar();
    // A 768 px tall screen; the bar's top at 400 hides its bottom 368px.
    const SCREEN = 768;
    const height = vi.spyOn(window, "innerHeight", "get").mockReturnValue(SCREEN);
    const box = { top: 500, bottom: 600 };
    vi.spyOn(row, "getBoundingClientRect").mockImplementation(() => ({ ...box, left: 16, right: 304, x: 16, y: box.top, width: 288, height: 100, toJSON: () => ({}) }));
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue({ top: 400, bottom: SCREEN, left: 0, right: 320, x: 0, y: 400, width: 320, height: SCREEN - 400, toJSON: () => ({}) });
    const rowScrolls: { options: unknown; margin: string }[] = [];
    const scroll = vi.fn((options: unknown) => {
      rowScrolls.push({ options, margin: row.style.scrollMarginBottom });
    });
    Object.defineProperty(row, "scrollIntoView", { value: scroll });
    const fake = fakeDeps();
    const scrollEnds: (() => void)[] = [];
    keepClearOfBar(row, vi.fn(), { ...fake.deps, onScrollEnd: (ended) => { scrollEnds.push(ended); return () => undefined; } });
    // A smooth scroll that stopped short: the row's bottom still under the bar.
    scrollEnds[0]!();
    expect(rowScrolls).toEqual([{ options: { block: "nearest" }, margin: `${SCREEN - 400 + ROW_TO_BAR_GAP}px` }]);
    // Clear of the bar: nothing to correct.
    Object.assign(box, { top: 200, bottom: 300 });
    scrollEnds[0]!();
    expect(rowScrolls).toHaveLength(1);
    // Under it again when the settle window ends: corrected once more, then nothing.
    Object.assign(box, { top: 500, bottom: 600 });
    fake.timers[0]!.done();
    expect(rowScrolls).toHaveLength(2);
    scrollEnds[0]!();
    expect(rowScrolls).toHaveLength(2);
    height.mockRestore();
    release();
  });

  it("with no bar on the page observes the row alone", () => {
    const row = document.createElement("div");
    const fake = fakeDeps();
    keepClearOfBar(row, vi.fn(), fake.deps);
    expect(fake.observed).toEqual([[row]]);
  });
});
