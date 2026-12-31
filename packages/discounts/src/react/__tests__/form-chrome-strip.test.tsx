// @vitest-environment jsdom
/**
 * Where the status strip is drawn (FUT-7310, ADR 0074 U6): in the chrome's row
 * while the row has room for it, and on its own line under the pill and the
 * pendências button when it has not. A test DOM has no layout, so the two
 * sizes the chrome measures (its own width and the room the row leaves) are
 * given here as a browser would report them.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormChrome } from "../form-chrome";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { Pendencia, StripChip } from "../step-keys";

const copy = PT_BR_DISCOUNTS_WEB_COPY;
const { chrome } = copy.steps;

const ISSUES: Pendencia[] = [{ step: 1, key: "name", where: chrome.where.identity, text: "Informe o nome" }];
const STRIP: StripChip[] = [
  { id: "active", label: "Pausado", warn: true },
  { id: "period", label: "Sem data de fim", warn: false },
];

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The boxes a browser would report: the chrome's own width and the room its row leaves for the strip. */
function laidOut(widths: { chrome: number; room: number }): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function box(this: HTMLElement): DOMRect {
    const sized: Record<string, number> = { "discount-form-chrome": widths.chrome, "discount-strip-room": widths.room };
    return new DOMRect(0, 0, sized[this.dataset.testid ?? ""] ?? 0, 40);
  });
}

/**
 * A browser that tells the chrome its boxes changed: the returned function is
 * the row resizing (a pill that grew, a pendência that appeared, a window
 * that shrank), after which every measured box is read again.
 */
function resizable(): (widths: { chrome: number; room: number }) => void {
  const watching = new Set<() => void>();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly report: () => void;
      constructor(report: (entries: readonly unknown[]) => void) {
        this.report = () => report([]);
      }
      observe(): void {
        watching.add(this.report);
      }
      unobserve(): void {
        watching.delete(this.report);
      }
      disconnect(): void {
        watching.delete(this.report);
      }
    },
  );
  return (widths) => {
    vi.restoreAllMocks();
    laidOut(widths);
    act(() => {
      for (const report of Array.from(watching)) report();
    });
  };
}

function chip(id: StripChip["id"]): HTMLElement {
  return within(screen.getByTestId("discount-status-strip")).getByTestId(`discount-strip-${id}`);
}

/** The keyboard is given to an element, as Tab or a click would. */
function giveKeyboard(to: HTMLElement): void {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- this gives the focus, in the same turn; it asserts none.
    to.focus();
  });
}

/** The element the keyboard is on, and the strip's one Tab stop, by test id. */
async function keyboardIsOn(testId: string, stop: StripChip["id"]): Promise<void> {
  await waitFor(() => {
    expect(document.activeElement?.getAttribute("data-testid")).toBe(testId);
    expect(STRIP.map(({ id }) => [id, chip(id).getAttribute("tabindex")])).toEqual(STRIP.map(({ id }) => [id, id === stop ? "0" : "-1"]));
  });
}

function mountChrome(over: Partial<Parameters<typeof FormChrome>[0]> = {}) {
  const onChip = vi.fn();
  render(<FormChrome copy={copy} editing dirty issues={ISSUES} strip={STRIP} seeAll={null} onIssue={vi.fn()} onChip={onChip} {...over} />);
  const frame = screen.getByTestId("discount-form-chrome");
  const [row] = Array.from(frame.children);
  if (!(row instanceof HTMLElement)) throw new Error("the chrome has no row");
  return { frame, row, room: screen.getByTestId("discount-strip-room"), strip: screen.getByTestId("discount-status-strip"), onChip };
}

describe("where the chrome draws the status strip", () => {
  it("keeps it in the row, between the pill and the pendências, while the row has room", () => {
    // 390 wide with the pill alone: the strip keeps 162 px.
    laidOut({ chrome: 358, room: 162.3 });
    const { row, room, strip } = mountChrome({ issues: [] });

    expect(room.contains(strip)).toBe(true);
    expect(row.contains(strip)).toBe(true);
  });

  it("draws it on its own line under the row when the row leaves it a sliver", () => {
    // 390 wide with "Alterações não salvas" and "1 pendência": 47.6 px were left.
    laidOut({ chrome: 358, room: 47.6 });
    const { frame, row, room, strip } = mountChrome();

    expect(row.contains(strip)).toBe(false);
    expect(room.childElementCount).toBe(0);
    expect(strip.parentElement).toBe(frame);
    // Under the row that holds the pill and the pendências button, in that order.
    expect(Array.from(frame.children).indexOf(strip)).toBe(1);
    expect(within(row).getByTestId("discount-state-pill")).toBeTruthy();
    expect(within(row).getByTestId("discount-issues-button")).toBeTruthy();
    expect(screen.getAllByTestId("discount-status-strip")).toHaveLength(1);
  });

  it("on its own line the chips still answer, and the pendências open under them", () => {
    laidOut({ chrome: 358, room: 47.6 });
    const { frame, strip, onChip } = mountChrome();

    fireEvent.click(within(strip).getByTestId("discount-strip-period"));
    expect(onChip).toHaveBeenCalledWith(STRIP[1]);

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    expect(Array.from(frame.children).indexOf(screen.getByTestId("discount-issues-panel"))).toBe(2);
  });

  it("keeps it in the row at the smallest room it is drawn in, and moves it one pixel under", () => {
    laidOut({ chrome: 358, room: 120 });
    const fits = mountChrome();
    expect(fits.row.contains(fits.strip)).toBe(true);
    cleanup();

    laidOut({ chrome: 358, room: 119 });
    const tight = mountChrome();
    expect(tight.row.contains(tight.strip)).toBe(false);
  });

  it("keeps it in the row before anything is measured", () => {
    // No layout at all (a server render, a test DOM): every box reads 0.
    const { row, strip } = mountChrome();
    expect(row.contains(strip)).toBe(true);
  });

  it("draws no strip and no line for it while creating", () => {
    laidOut({ chrome: 358, room: 47.6 });
    render(<FormChrome copy={copy} editing={false} dirty={false} issues={ISSUES} strip={[]} seeAll={null} onIssue={vi.fn()} onChip={vi.fn()} />);

    expect(screen.queryAllByTestId("discount-status-strip")).toHaveLength(0);
    expect(screen.queryAllByTestId("discount-strip-room")).toHaveLength(0);
    expect(screen.getByTestId("discount-form-chrome").childElementCount).toBe(1);
  });

  it("keeps the keyboard on the chip that had it when the strip goes under the row", async () => {
    const resize = resizable();
    laidOut({ chrome: 358, room: 162.3 });
    const { frame, row } = mountChrome();
    giveKeyboard(chip("period"));
    await keyboardIsOn("discount-strip-period", "period");

    resize({ chrome: 358, room: 47.6 });

    const strip = screen.getByTestId("discount-status-strip");
    expect(strip.parentElement).toBe(frame);
    expect(row.contains(strip)).toBe(false);
    await keyboardIsOn("discount-strip-period", "period");
  });

  it("keeps it there when the strip comes back to the row", async () => {
    const resize = resizable();
    laidOut({ chrome: 358, room: 47.6 });
    const { row } = mountChrome();
    giveKeyboard(chip("period"));

    resize({ chrome: 358, room: 162.3 });

    const strip = screen.getByTestId("discount-status-strip");
    expect(row.contains(strip)).toBe(true);
    await keyboardIsOn("discount-strip-period", "period");
  });

  it("takes the keyboard from nothing else when the strip moves with no chip in focus", async () => {
    const resize = resizable();
    laidOut({ chrome: 358, room: 162.3 });
    mountChrome();
    giveKeyboard(chip("period"));
    giveKeyboard(screen.getByTestId("discount-issues-button"));

    resize({ chrome: 358, room: 47.6 });

    // The chip Tab last stopped on is still the strip's one stop.
    await keyboardIsOn("discount-issues-button", "period");
  });
});
