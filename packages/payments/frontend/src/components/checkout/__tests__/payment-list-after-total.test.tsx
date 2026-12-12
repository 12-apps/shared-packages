// @vitest-environment jsdom
/**
 * FUT-6728 — the host's `afterTotal` slot: its rows sit immediately under
 * "Total" in the computer's "Resumo do pedido" column and in the phone's
 * summary sheet, above the credit rows. Absent, the body is drawn as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

import { SAVED_VISA, onPageStore, renderList, stubClient } from "./list-harness";

const LINES = [{ key: "a", quantity: 1, name: "Pizza", totalLabel: "R$ 143,00" }];
const AFTER = <div data-testid="host-after-total">Pontos ganhos 143</div>;

function frameWidth(width: number): void {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width, height: 800, top: 0, left: 0, right: width, bottom: 800, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
}

const follows = (a: HTMLElement, b: HTMLElement): boolean => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

async function column(): Promise<HTMLElement> {
  const found = await screen.findByTestId("list-summary-column");
  await within(found).findByTestId("list-summary-body");
  return found;
}

async function sheet(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByTestId("list-summary-toggle"));
  const opened = await screen.findByTestId("list-summary-sheet");
  await within(opened).findByTestId("list-summary-body");
  return opened;
}

const CREDIT = { label: "Crédito da loja", amountLabel: "− R$ 5,00" };

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("on a computer", () => {
  beforeEach(() => frameWidth(1280));

  it("draws the host's rows immediately under Total, before the credit rows", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES, list: { afterTotal: AFTER, credit: CREDIT, amountDueLabel: "R$ 22,00" } });
    const drawn = await column();
    const total = within(drawn).getByTestId("payment-step-total");
    const after = within(drawn).getByTestId("host-after-total");
    expect(follows(total, after)).toBe(true);
    expect(follows(after, within(drawn).getByTestId("list-summary-credit"))).toBe(true);
    expect(within(drawn).getByTestId("list-summary-after-total").previousElementSibling?.contains(total)).toBe(true);
  });

  it("absent: no slot is drawn", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES });
    const drawn = await column();
    expect(within(drawn).getByTestId("payment-step-total").textContent).toBe("TotalR$ 27,00");
    await waitFor(() => expect(within(drawn).queryByTestId("list-summary-after-total")).toBeNull());
  });
});

describe("on a phone", () => {
  beforeEach(() => frameWidth(390));

  it("draws the host's rows immediately under Total in the summary sheet", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES, list: { summary: "1 item", afterTotal: AFTER } });
    const opened = await sheet();
    expect(follows(within(opened).getByTestId("payment-step-total"), within(opened).getByTestId("host-after-total"))).toBe(true);
  });

  it("alone it is enough to give the bar's line its sheet", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), list: { summary: "1 item", afterTotal: AFTER } });
    await screen.findByTestId("list-summary-toggle");
  });

  it("absent: the sheet holds no slot", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), lines: LINES, list: { summary: "1 item" } });
    const opened = await sheet();
    expect(within(opened).getByTestId("payment-step-total").textContent).toBe("TotalR$ 27,00");
    await waitFor(() => expect(within(opened).queryByTestId("list-summary-after-total")).toBeNull());
  });
});
