// @vitest-environment jsdom
/**
 * A refusal the host explains itself (`paymentList.ownedRefusals`).
 *
 * A host can refuse a raise for a reason it already shows beside the list: a
 * delivery fee that moved under the buyer is told by the host's own notice over
 * the methods ("O frete mudou: R$ 11,40", with the new total). The list then
 * also drew its red "Não foi possível continuar" panel and a "Tentar novamente"
 * under the methods, so the step said it twice, once as a failure, with two
 * buttons for the same act. A code the host owns draws no panel: the press
 * settles back to the list, and the bar's own button raises afresh.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

import type { CreateOrderRequest, CreateOrderResult } from "../types";
import { onPageStore, orderFor, renderList, stubClient } from "./list-harness";

const radio = (testId: string): HTMLInputElement => screen.getByTestId(`${testId}-radio`) as HTMLInputElement;
const payButton = (): HTMLButtonElement => screen.getByTestId("list-pay") as HTMLButtonElement;

const REFUSED: CreateOrderResult = { ok: false, error: { code: "FEE_MOVED", message: "O frete mudou. Nada foi cobrado.", field: null } };

// A raised Pix is parked for the session: each case starts with none.
beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  cleanup();
});

async function pressPix(ownedRefusals?: readonly string[]) {
  const createOrder = vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => (createOrder.mock.calls.length === 1 ? REFUSED : { ok: true, data: orderFor(input.method) }));
  renderList({ config: onPageStore(), client: stubClient([]), createOrder, list: ownedRefusals ? { ownedRefusals } : {} });
  await screen.findByTestId("payment-list");
  fireEvent.click(radio("list-option-PIX"));
  fireEvent.click(payButton());
  await waitFor(() => expect(createOrder).toHaveBeenCalledTimes(1));
  return createOrder;
}

describe("a refusal the host owns", () => {
  it("draws no error panel and no retry, and the bar's button raises again", async () => {
    const createOrder = await pressPix(["FEE_MOVED"]);
    // Settled back to the list with nothing under the methods: no panel, no retry.
    await waitFor(() => {
      expect(payButton().disabled).toBe(false);
      expect(screen.queryByTestId("checkout-error")).toBeNull();
      expect(screen.queryByTestId("checkout-retry-payment")).toBeNull();
    });
    fireEvent.click(payButton());
    await screen.findByTestId("list-pix");
    expect(createOrder).toHaveBeenCalledTimes(2);
  });

  it("still draws the panel for a code the host did not claim", async () => {
    await pressPix(["SOMETHING_ELSE"]);
    expect(await screen.findByTestId("checkout-error")).toBeTruthy();
  });

  it("draws the panel as before when the host owns nothing", async () => {
    await pressPix();
    expect(await screen.findByTestId("checkout-error")).toBeTruthy();
  });
});
