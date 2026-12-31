// @vitest-environment jsdom
/**
 * Where the status strip is drawn (FUT-7310, ADR 0074 U6): in the chrome's row
 * while the chrome is wide enough for it, and on its own line under the pill
 * and the pendências button when it is not. The chrome's width alone decides,
 * so the strip never changes place while a field is typed in. A test DOM has
 * no layout, so the boxes are given here as a browser would report them.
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

/** What a browser draws beside the strip, in px: the pill by its text, the pendências button, the gap. */
const SAVED_PILL = 51.4;
const DIRTY_PILL = 155.7;
const ISSUES_BUTTON = 106.7;
const GAP = 8;

/** The room the row leaves the strip in a chrome this wide, read off what the row holds now. */
function roomIn(width: number): number {
  const pill = screen.queryByTestId("discount-state-pill")?.textContent === chrome.saved ? SAVED_PILL : DIRTY_PILL;
  const button = screen.queryByTestId("discount-issues-button") ? ISSUES_BUTTON + GAP : 0;
  return width - pill - GAP - button;
}

/** The boxes a browser would report in a chrome this wide: its own, and the room its row leaves for the strip. */
function laidOut(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function box(this: HTMLElement): DOMRect {
    const id = this.dataset.testid ?? "";
    const wide = id === "discount-form-chrome" ? width : id === "discount-chips-room" ? roomIn(width) : 0;
    return new DOMRect(0, 0, wide, 40);
  });
}

/**
 * A browser that tells the chrome its boxes changed: the returned function is
 * a box resizing (a window that shrank, a pill that grew, a pendência that
 * appeared), after which every measured box is read again.
 */
function resizable(): (width: number) => void {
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
  return (width) => {
    vi.restoreAllMocks();
    laidOut(width);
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
  const draw = (props: Partial<Parameters<typeof FormChrome>[0]>) => (
    <FormChrome copy={copy} editing dirty issues={ISSUES} strip={STRIP} seeAll={null} onIssue={vi.fn()} onChip={onChip} {...props} />
  );
  const { rerender } = render(draw(over));
  const frame = screen.getByTestId("discount-form-chrome");
  const [row] = Array.from(frame.children);
  if (!(row instanceof HTMLElement)) throw new Error("the chrome has no row");
  return { frame, row, room: screen.getByTestId("discount-chips-room"), strip: screen.getByTestId("discount-status-strip"), onChip, redraw: (props: typeof over) => rerender(draw(props)) };
}

/** The states one edit goes through: saved, changed, a pendência raised, the pendência resolved. */
const TYPING: Partial<Parameters<typeof FormChrome>[0]>[] = [
  { dirty: false, issues: [] },
  { dirty: true, issues: [] },
  { dirty: true, issues: ISSUES },
  { dirty: true, issues: [] },
];

describe("where the chrome draws the status strip", () => {
  it("keeps it in the row, between the pill and the pendências, in a chrome wide enough", () => {
    laidOut(480);
    const { row, room, strip } = mountChrome();

    expect(room.contains(strip)).toBe(true);
    expect(row.contains(strip)).toBe(true);
  });

  it("draws it on its own line under the row in a narrow chrome", () => {
    // A 390 phone: the chrome is 326 px, and the row would leave the strip 47.6.
    laidOut(326);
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
    laidOut(326);
    const { frame, strip, onChip } = mountChrome();

    fireEvent.click(within(strip).getByTestId("discount-strip-period"));
    expect(onChip).toHaveBeenCalledWith(STRIP[1]);

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    expect(Array.from(frame.children).indexOf(screen.getByTestId("discount-issues-panel"))).toBe(2);
  });

  it("keeps it in the row at the narrowest chrome that holds it, and moves it one pixel under", () => {
    laidOut(416);
    const fits = mountChrome();
    expect(fits.row.contains(fits.strip)).toBe(true);
    cleanup();

    laidOut(415);
    const tight = mountChrome();
    expect(tight.row.contains(tight.strip)).toBe(false);
  });

  it.each([
    ["under the row in a narrow chrome", 326, false],
    ["under the row in the dialog on a phone", 358, false],
    ["in the row in a wide chrome", 480, true],
  ])("leaves it %s while the pill grows and a pendência comes and goes", (_where, width, inRow) => {
    const resize = resizable();
    laidOut(width);
    const { row, strip, redraw } = mountChrome(TYPING[0]);

    for (const state of TYPING) {
      redraw(state);
      // The row's boxes changed with what it holds, and the browser says so.
      resize(width);
      // The very strip that was there: neither moved nor drawn anew.
      expect(screen.getByTestId("discount-status-strip")).toBe(strip);
      expect(row.contains(strip)).toBe(inRow);
    }
  });

  it("keeps it in the row before anything is measured", () => {
    // No layout at all (a server render, a test DOM): every box reads 0.
    const { row, strip } = mountChrome();
    expect(row.contains(strip)).toBe(true);
  });

  it("draws no strip and no line for it while creating", () => {
    laidOut(326);
    render(<FormChrome copy={copy} editing={false} dirty={false} issues={ISSUES} strip={[]} seeAll={null} onIssue={vi.fn()} onChip={vi.fn()} />);

    expect(screen.queryAllByTestId("discount-status-strip")).toHaveLength(0);
    expect(screen.queryAllByTestId("discount-chips-room")).toHaveLength(0);
    expect(screen.getByTestId("discount-form-chrome").childElementCount).toBe(1);
  });

  it("keeps the keyboard on the chip that had it when the strip goes under the row", async () => {
    const resize = resizable();
    laidOut(480);
    const { frame, row } = mountChrome();
    giveKeyboard(chip("period"));
    await keyboardIsOn("discount-strip-period", "period");

    resize(326);

    const strip = screen.getByTestId("discount-status-strip");
    expect(strip.parentElement).toBe(frame);
    expect(row.contains(strip)).toBe(false);
    await keyboardIsOn("discount-strip-period", "period");
  });

  it("keeps it there when the strip comes back to the row", async () => {
    const resize = resizable();
    laidOut(326);
    const { row } = mountChrome();
    giveKeyboard(chip("period"));

    resize(480);

    const strip = screen.getByTestId("discount-status-strip");
    expect(row.contains(strip)).toBe(true);
    await keyboardIsOn("discount-strip-period", "period");
  });

  it("takes the keyboard from nothing else when the strip moves with no chip in focus", async () => {
    const resize = resizable();
    laidOut(480);
    mountChrome();
    giveKeyboard(chip("period"));
    giveKeyboard(screen.getByTestId("discount-issues-button"));

    resize(326);

    // The chip Tab last stopped on is still the strip's one stop.
    await keyboardIsOn("discount-issues-button", "period");
  });
});
