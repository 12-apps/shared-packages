// @vitest-environment jsdom
/**
 * The bar's summary takes an info node (an (i) button) drawn beside it and
 * OUTSIDE the phone's "Ver resumo" button: a control cannot sit in a button, and
 * a screen reader reads a button in a button as one control.
 *
 *  - the info node is a sibling of the toggle, never a descendant;
 *  - pressing it neither opens nor closes the summary sheet;
 *  - it is placed over the summary's `SUMMARY_INFO_ANCHOR` element;
 *  - a computer's column draws it too, beside the plain summary;
 *  - with no `summaryInfo` nothing is added: no wrapper, no node.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { JSX } from "react";

import { SUMMARY_INFO_ANCHOR } from "../list/summary-info";

import { SAVED_VISA, onPageStore, renderList, stubClient, uninstallWallets } from "./list-harness";

const LINES = [{ key: "marmita", quantity: 1, name: "Marmita de Frango Grelhado", totalLabel: "R$ 26,90" }];

function Summary(): JSX.Element {
  return (
    <span>
      2 itens · Taxa de entrega <span style={{ whiteSpace: "nowrap" }}>R$ 6,00<span {...{ [SUMMARY_INFO_ANCHOR]: "" }} aria-hidden="true" /></span>
    </span>
  );
}

const pressed = vi.fn();

function Info(): JSX.Element {
  return <button type="button" aria-label="Por quê?" aria-expanded="false" onClick={pressed}>i</button>;
}

function frameWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const at = this.hasAttribute(SUMMARY_INFO_ANCHOR) ? { left: 120, top: 4, width: 20, height: 20 } : { left: 0, top: 0, width, height: 800 };
    return { ...at, right: at.left + at.width, bottom: at.top + at.height, x: at.left, y: at.top, toJSON: () => ({}) } as DOMRect;
  });
}

function renderPhone(withInfo: boolean): void {
  renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES, cartTotal: "R$ 26,90", list: { summary: <Summary />, summaryInfo: withInfo ? <Info /> : undefined } });
}

/** The node shows once its placing has landed (it is hidden, and so unread, until then). */
async function placed(): Promise<HTMLElement> {
  await waitFor(() => expect(screen.getByTestId("list-summary-info").style.visibility).toBe("visible"));
  return screen.getByTestId("list-summary-info");
}

beforeEach(() => {
  window.sessionStorage.clear();
  pressed.mockClear();
  frameWidth(390);
});
afterEach(() => {
  vi.restoreAllMocks();
  uninstallWallets();
  cleanup();
});

describe("a phone", () => {
  it("draws the info node beside the toggle button, not inside it", async () => {
    renderPhone(true);
    const toggle = await screen.findByTestId("list-summary-toggle");
    await placed();
    const info = screen.getByRole("button", { name: "Por quê?" });
    expect(toggle.contains(info)).toBe(false);
    expect(toggle.querySelector("button")).toBeNull();
    expect(screen.getByTestId("list-summary-info-host").contains(toggle)).toBe(true);
    expect(screen.getByTestId("list-summary-info-host").contains(info)).toBe(true);
  });

  it("presses the info node without toggling the summary sheet", async () => {
    renderPhone(true);
    const toggle = await screen.findByTestId("list-summary-toggle");
    await placed();
    fireEvent.click(screen.getByRole("button", { name: "Por quê?" }));
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("list-summary-sheet")).toBeNull();
  });

  it("places the node over the anchor in the summary", async () => {
    renderPhone(true);
    await screen.findByTestId("list-summary-toggle");
    const placedStyle = (await placed()).style;
    expect(placedStyle.left).toBe("120px");
    expect(placedStyle.top).toBe("4px");
    expect(placedStyle.height).toBe("20px");
  });

  it("adds nothing without an info node", async () => {
    renderPhone(false);
    const toggle = await screen.findByTestId("list-summary-toggle");
    expect(toggle.textContent).toContain("Ver resumo");
    expect(screen.queryByTestId("list-summary-info-host")).toBeNull();
    expect(screen.queryByTestId("list-summary-info")).toBeNull();
  });
});
