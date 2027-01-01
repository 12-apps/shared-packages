// @vitest-environment jsdom
/**
 * Where the status strip is drawn (FUT-7310): in the chrome's ONE row, between
 * the pill and the pendências button, at every width and in every state of an
 * edit. A strip that took a second line when the row got tight would move the
 * whole form under it, in the middle of a word when a pendência appears. A test
 * DOM has no layout, so the boxes a browser would report are given here: a
 * chrome that measured itself to place the strip would be seen doing it.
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

/** The boxes a browser would report in a chrome this wide: its own, and the one the row leaves around the strip. */
function laidOut(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function box(this: HTMLElement): DOMRect {
    const frame = this.dataset.testid === "discount-form-chrome";
    const room = this.querySelectorAll(":scope > [data-testid='discount-status-strip']").length > 0;
    return new DOMRect(0, 0, frame ? width : room ? roomIn(width) : 0, 40);
  });
}

/**
 * A browser that tells the chrome its boxes changed: the returned function is
 * a box resizing (a pill that grew, a pendência that appeared), after which every measured box is read again.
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
  return { frame, row, strip: screen.getByTestId("discount-status-strip"), onChip, redraw: (props: typeof over) => rerender(draw(props)) };
}

/** The strip is a piece of the chrome's one row, after the pill and before the pendências, and nothing is under that row. */
function expectInTheRow({ frame, row, strip }: Pick<ReturnType<typeof mountChrome>, "frame" | "row" | "strip">): void {
  expect(frame.childElementCount).toBe(1);
  expect(getComputedStyle(row).flexWrap).not.toBe("wrap");
  const pieces = Array.from(row.children).map((piece) =>
    ["discount-state-pill", "discount-status-strip", "discount-issues-button"].find(
      (id) => piece.matches(`[data-testid="${id}"]`) || piece.querySelectorAll(`[data-testid="${id}"]`).length > 0,
    ),
  );
  const button = screen.queryByTestId("discount-issues-button") ? ["discount-issues-button"] : [];
  expect(pieces).toEqual(["discount-state-pill", "discount-status-strip", ...button]);
  // The very strip that was there: neither moved nor drawn anew.
  expect(screen.getByTestId("discount-status-strip")).toBe(strip);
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
    expectInTheRow(mountChrome());
  });

  it("keeps it in the one row in a narrow chrome too", () => {
    // A 390 phone: the chrome is 326 px, and the row leaves the strip 47.6.
    laidOut(326);
    expectInTheRow(mountChrome());
  });

  it("in a narrow chrome the chips still answer, and the pendências open under the row", () => {
    laidOut(326);
    const { frame, strip, onChip } = mountChrome();

    fireEvent.click(within(strip).getByTestId("discount-strip-period"));
    expect(onChip).toHaveBeenCalledWith(STRIP[1]);

    fireEvent.click(screen.getByTestId("discount-issues-button"));
    expect(Array.from(frame.children).indexOf(screen.getByTestId("discount-issues-panel"))).toBe(1);
  });

  it.each([
    ["in the row in a narrow chrome", 326],
    ["in the row in the dialog on a phone", 358],
    ["in the row in a wide chrome", 480],
  ])("leaves it %s while the pill grows and a pendência comes and goes", (_where, width) => {
    const resize = resizable();
    laidOut(width);
    const { redraw, ...drawn } = mountChrome(TYPING[0]);

    for (const state of TYPING) {
      redraw(state);
      // The row's boxes changed with what it holds, and the browser says so.
      resize(width);
      expectInTheRow(drawn);
    }
  });

  it("keeps it in the row before anything is measured", () => {
    // No layout at all (a server render, a test DOM): every box reads 0.
    expectInTheRow(mountChrome());
  });

  it("draws no strip and no line for it while creating", () => {
    laidOut(326);
    render(<FormChrome copy={copy} editing={false} dirty={false} issues={ISSUES} strip={[]} seeAll={null} onIssue={vi.fn()} onChip={vi.fn()} />);

    expect(screen.queryAllByTestId("discount-status-strip")).toHaveLength(0);
    expect(screen.getByTestId("discount-form-chrome").childElementCount).toBe(1);
  });

  it("keeps the keyboard on the chip that had it while the pill grows and a pendência comes and goes", async () => {
    const resize = resizable();
    laidOut(326);
    const { redraw } = mountChrome(TYPING[0]);
    giveKeyboard(chip("period"));

    for (const state of TYPING) {
      redraw(state);
      resize(326);
      await keyboardIsOn("discount-strip-period", "period");
    }
  });
});
