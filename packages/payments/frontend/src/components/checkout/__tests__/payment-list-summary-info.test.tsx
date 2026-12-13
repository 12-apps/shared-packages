// @vitest-environment jsdom
/**
 * The bar's summary takes an info node (an (i) button) drawn beside it and
 * OUTSIDE the phone's "Ver resumo" button: a control cannot sit in a button, and
 * a screen reader reads a button in a button as one control.
 *
 *  - the info node is a sibling of the toggle, never a descendant;
 *  - pressing it neither opens nor closes the summary sheet;
 *  - both share a `position: relative` box, for the host to position the node in;
 *  - a bar with no sheet to open (the Pix screen, the hand-off, a list with no lines) draws it too, beside the plain summary;
 *  - with no `summaryInfo` nothing is added: no wrapper, no node.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { JSX } from "react";

import { SAVED_VISA, onPageStore, renderList, stubClient, uninstallWallets } from "./list-harness";

const LINES = [{ key: "marmita", quantity: 1, name: "Marmita de Frango Grelhado", totalLabel: "R$ 26,90" }];

function Summary(): JSX.Element {
  return <span>2 itens · Taxa de entrega R$ 6,00</span>;
}

const pressed = vi.fn();

function Info(): JSX.Element {
  return <button type="button" aria-label="Por quê?" aria-expanded="false" onClick={pressed}>i</button>;
}

function renderPhone(withInfo: boolean): void {
  renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES, cartTotal: "R$ 26,90", list: { summary: <Summary />, summaryInfo: withInfo ? <Info /> : undefined } });
}

beforeEach(() => {
  window.sessionStorage.clear();
  pressed.mockClear();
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
    const info = screen.getByRole("button", { name: "Por quê?" });
    expect(toggle.contains(info)).toBe(false);
    expect(toggle.querySelectorAll("button")).toHaveLength(0);
    const host = info.parentElement;
    expect(host?.contains(toggle)).toBe(true);
    expect(host?.contains(info)).toBe(true);
  });

  it("presses the info node without toggling the summary sheet", async () => {
    renderPhone(true);
    const toggle = await screen.findByTestId("list-summary-toggle");
    fireEvent.click(screen.getByRole("button", { name: "Por quê?" }));
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryAllByTestId("list-summary-sheet")).toHaveLength(0);
  });

  it("shares a position: relative box with the toggle, for the host to place the node in", async () => {
    renderPhone(true);
    const toggle = await screen.findByTestId("list-summary-toggle");
    const box = screen.getByRole("button", { name: "Por quê?" }).parentElement;
    expect(box).toBe(toggle.parentElement);
    expect(getComputedStyle(box as HTMLElement).position).toBe("relative");
  });

  it("adds nothing without an info node", async () => {
    renderPhone(false);
    const toggle = await screen.findByTestId("list-summary-toggle");
    expect(toggle.textContent).toContain("Ver resumo");
    expect(screen.queryAllByRole("button", { name: "Por quê?" })).toHaveLength(0);
  });
});

describe("a bar with no summary sheet", () => {
  it("still draws the info node, beside the plain summary", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), cartTotal: "R$ 26,90", list: { summary: <Summary />, summaryInfo: <Info /> } });
    const info = await screen.findByRole("button", { name: "Por quê?" });
    expect(screen.queryAllByTestId("list-summary-toggle")).toHaveLength(0);
    const summary = screen.getByTestId("list-bar-summary");
    expect(info.parentElement?.contains(summary)).toBe(true);
    expect(summary.contains(info)).toBe(false);
    fireEvent.click(info);
    expect(pressed).toHaveBeenCalledTimes(1);
  });
});
