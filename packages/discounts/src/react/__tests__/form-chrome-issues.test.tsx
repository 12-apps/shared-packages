// @vitest-environment jsdom
/**
 * The pendências button of the chrome's one row (FUT-7310): in words where the
 * chrome has room for them, the warning sign and the number where it has not.
 * The chrome's own width decides, never the window's, and the button's name is
 * the whole sentence in both forms. A test DOM has no layout, so the width a
 * browser would report is given here.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EN_US_DISCOUNTS_WEB_COPY } from "../en-US";
import { FormChrome } from "../form-chrome";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { Pendencia } from "../step-keys";

const copy = PT_BR_DISCOUNTS_WEB_COPY;

/** The narrowest chrome that holds "Alterações não salvas", a chip's room and "100 pendências". */
const FITS = 424;

const issuesOf = (count: number): Pendencia[] =>
  Array.from({ length: count }, (_, index) => ({ step: 1, key: "name", where: copy.steps.chrome.where.identity, text: `Informe o nome ${index}` }));

/** What the browser reports: the chrome's width now, and who asked to be told when it changes. */
const browser = { width: 0, watching: new Set<() => void>() };

beforeEach(() => {
  browser.width = 0;
  browser.watching.clear();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function box(this: HTMLElement): DOMRect {
    return new DOMRect(0, 0, this.dataset.testid === "discount-form-chrome" ? browser.width : 0, 40);
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private readonly report: () => void;
      constructor(report: (entries: readonly unknown[]) => void) {
        this.report = () => report([]);
      }
      observe(): void {
        browser.watching.add(this.report);
      }
      unobserve(): void {
        browser.watching.delete(this.report);
      }
      disconnect(): void {
        browser.watching.delete(this.report);
      }
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function resizeTo(width: number): void {
  browser.width = width;
  act(() => {
    for (const report of Array.from(browser.watching)) report();
  });
}

function mountAt(width: number, over: Partial<Parameters<typeof FormChrome>[0]> = {}) {
  browser.width = width;
  const onIssue = vi.fn();
  render(<FormChrome copy={copy} editing dirty issues={issuesOf(10)} strip={[]} seeAll={null} onIssue={onIssue} onChip={vi.fn()} {...over} />);
  return { onIssue };
}

const button = (): HTMLElement => screen.getByTestId("discount-issues-button");
const sign = (): number => button().querySelectorAll("svg").length;

/** The sign and the number, named by the whole sentence; the sign says nothing itself. */
function expectSign(count: number, sentence: string): void {
  expect(button().textContent).toBe(String(count));
  expect(sign()).toBe(1);
  expect(button().querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("button", { name: sentence })).toBe(button());
}

function expectWords(sentence: string): void {
  expect(button().textContent).toBe(sentence);
  expect(sign()).toBe(0);
  expect(screen.getByRole("button", { name: sentence })).toBe(button());
}

describe("the pendências button and the chrome's width", () => {
  it.each([
    [1, "1 pendência"],
    [10, "10 pendências"],
    [100, "100 pendências"],
  ])("draws the sign and %i in a chrome with no room, and the words in one with room", (count, sentence) => {
    mountAt(FITS - 1, { issues: issuesOf(count) });
    expectSign(count, sentence);
    resizeTo(FITS);
    expectWords(sentence);
  });

  it.each([
    [1, "1 open item"],
    [10, "10 open items"],
  ])("names it in English too, for %i", (count, sentence) => {
    mountAt(326, { copy: EN_US_DISCOUNTS_WEB_COPY, issues: issuesOf(count) });
    expectSign(count, sentence);
    resizeTo(900);
    expectWords(sentence);
  });

  it("does the same while creating, in one row that never wraps", () => {
    mountAt(326, { editing: false, dirty: false, seeAll: { all: false, onToggle: vi.fn() } });
    expectSign(10, "10 pendências");
    const [row] = Array.from(screen.getByTestId("discount-form-chrome").children);
    expect(row && getComputedStyle(row).flexWrap).not.toBe("wrap");
    expect(row?.contains(screen.getByTestId("discount-see-all"))).toBe(true);
    expect(row?.contains(button())).toBe(true);
  });

  it("lets the link's label break in a row too narrow for its line, and no text shrinks", () => {
    mountAt(256, { editing: false, dirty: false, seeAll: { all: false, onToggle: vi.fn() } });
    const label = getComputedStyle(screen.getByTestId("discount-see-all"));
    expect(label.whiteSpace).not.toBe("nowrap");
    expect(label.textAlign).toBe("left");
    expect(label.fontSize).toBe("0.875rem");
  });

  it("leaves the sign the button's own ink, which follows a hover", () => {
    mountAt(326);
    const ink = (element: Element): string => getComputedStyle(element).color;
    expect(ink(button().querySelector("svg") as SVGElement)).toBe(ink(button()));
  });

  it("reads the chrome and not the window: a narrow chrome in a wide window", () => {
    vi.stubGlobal("innerWidth", 1920);
    mountAt(358);
    expectSign(10, "10 pendências");
  });

  it("keeps the words while nothing is measured", () => {
    mountAt(0);
    expectWords("10 pendências");
  });

  it("has no button, and no sign, with nothing pending", () => {
    mountAt(326, { issues: [] });
    expect(screen.queryAllByTestId("discount-issues-button")).toHaveLength(0);
    expect(screen.getByTestId("discount-form-chrome").querySelectorAll("svg")).toHaveLength(0);
  });
});

describe("the panel behind the sign", () => {
  it("opens, says so, and an item answers with itself and closes it", () => {
    const { onIssue } = mountAt(326);
    expect(button().getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(button());
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(button().getAttribute("aria-controls")).toBe(screen.getByTestId("discount-issues-panel").id);

    fireEvent.click(screen.getByTestId("discount-issue-3"));
    expect(onIssue).toHaveBeenCalledExactlyOnceWith(issuesOf(10)[3]);
    expect(screen.queryAllByTestId("discount-issues-panel")).toHaveLength(0);
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("stays open, on the very same button, while the chrome widens and narrows", () => {
    mountAt(326);
    const pressed = button();
    fireEvent.click(pressed);
    for (const width of [900, 326]) {
      resizeTo(width);
      // The same element: whoever is on it with the keyboard stays there.
      expect(button()).toBe(pressed);
      expect(button().getAttribute("aria-expanded")).toBe("true");
      expect(screen.getAllByTestId("discount-issues-panel")).toHaveLength(1);
    }
    expectSign(10, "10 pendências");
  });
});
