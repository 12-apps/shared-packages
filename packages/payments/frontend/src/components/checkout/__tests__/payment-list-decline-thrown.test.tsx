// @vitest-environment jsdom
/**
 * FUT-6219 — a classified decline the SERVER THREW (an error envelope with `declineReason`)
 * is worded by its reason beside the card, like a FAILED snapshot.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

import { CHARGE_WINDOW_MS } from "../list/use-list-charge";
import type { ChargeOutcome, CreateOrderRequest, CreateOrderResult } from "../types";
import { onPageStore, orderFor, renderList, stubClient } from "./list-harness";

const payButton = (): HTMLButtonElement => screen.getByTestId("list-pay") as HTMLButtonElement;
const field = (testId: string): HTMLInputElement => {
  const node = screen.getByTestId(testId);
  return (node instanceof HTMLInputElement ? node : node.querySelector("input")) as HTMLInputElement;
};

const INVALID_CARD_SENTENCE = "O banco recusou o cartão. Confira o número, a validade e o código de segurança.";

function recordingCreateOrder() {
  return vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => ({ ok: true, data: orderFor(input.method) }));
}

const scrolled = vi.fn();
const focusedOn = vi.spyOn(HTMLElement.prototype, "focus");

beforeEach(() => {
  window.sessionStorage.clear();
  scrolled.mockReset();
  focusedOn.mockClear();
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  cleanup();
});

/** A buyer with no saved card, the card typed in full. */
async function typedCard(client = stubClient(), createOrder = recordingCreateOrder()) {
  renderList({ config: onPageStore(), client, createOrder });
  const cardRow = await screen.findByTestId("list-option-CARD-radio");
  fireEvent.click(cardRow);
  await waitFor(() => expect(screen.getByTestId("card-number")).toBeTruthy());
  fireEvent.change(field("card-number"), { target: { value: "4111 1111 1111 1111" } });
  fireEvent.change(field("card-holder"), { target: { value: "ANA TESTE" } });
  fireEvent.change(field("card-expiry"), { target: { value: "12/40" } });
  fireEvent.change(field("card-cvv"), { target: { value: "123" } });
  await waitFor(() => expect(payButton().disabled).toBe(false));
  return { client, createOrder };
}

/** Press Pagar and let the 5-second bar fill. */
async function press(): Promise<void> {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  fireEvent.click(payButton());
  await act(async () => {
    await vi.advanceTimersByTimeAsync(CHARGE_WINDOW_MS);
  });
  vi.useRealTimers();
}

function refusedWith(outcome: Omit<ChargeOutcome, "status">) {
  const client = stubClient();
  client.charge.mockResolvedValue({ ok: true, data: { status: "FAILED", ...outcome } } as never);
  return client;
}

/** The refusal is on screen, in view and focused, beside the card form — and the list never gave way. */
async function refusedBesideTheCard(sentence: string): Promise<void> {
  const alert = await screen.findByTestId("card-error");
  expect(alert.textContent).toContain(sentence);
  await waitFor(() => expect(screen.queryByTestId("payment-status")).toBeNull());
  expect(screen.getByTestId("card-number")).toBeTruthy();
  expect(scrolled).toHaveBeenCalled();
  // Given the focus, so a screen reader announces it (spied: jsdom focus is timing-bound).
  expect(focusedOn.mock.contexts).toContain(screen.getByTestId("charge-failure"));
}


function threw(error: Record<string, unknown>) {
  const client = stubClient();
  client.charge.mockResolvedValue({ ok: false, ...error } as never);
  return client;
}

const SERVER_MESSAGE = "O cartão não foi aceito. Confira os dados ou use outro cartão.";

describe("a thrown, classified decline is worded by its reason (FUT-6219)", () => {
  it("a 400 CARD_DECLINED with INVALID_CARD says INVALID_CARD's own sentence and keeps the order", async () => {
    const client = threw({ error: SERVER_MESSAGE, code: "CARD_DECLINED", declineReason: "INVALID_CARD" });
    const { createOrder } = await typedCard(client);
    await press();

    await refusedBesideTheCard(INVALID_CARD_SENTENCE);
    expect(screen.getByTestId("card-error").textContent).not.toContain(SERVER_MESSAGE);
    expect(field("card-cvv").getAttribute("aria-invalid")).toBe("true");
    // The next attempt goes against the SAME order, as after a snapshot decline.
    fireEvent.change(field("card-cvv"), { target: { value: "321" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    client.charge.mockResolvedValue({ ok: true, data: { status: "PAID" } } as never);
    await press();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it("INSUFFICIENT_FUNDS says its own sentence, the same as the snapshot path", async () => {
    await typedCard(threw({ error: SERVER_MESSAGE, code: "CARD_DECLINED", declineReason: "INSUFFICIENT_FUNDS" }));
    await press();
    const thrown = (await screen.findByTestId("card-error")).textContent;
    cleanup();

    await typedCard(refusedWith({ declineReason: "INSUFFICIENT_FUNDS" }));
    await press();
    const snapshot = (await screen.findByTestId("card-error")).textContent;

    expect(thrown).toBe(snapshot);
    expect(thrown).not.toContain(SERVER_MESSAGE);
  });

  it("a 400 CARD_DECLINED with no reason shows the server's message", async () => {
    await typedCard(threw({ error: SERVER_MESSAGE, code: "CARD_DECLINED" }));
    await press();

    await refusedBesideTheCard(SERVER_MESSAGE);
  });

  it("a non-decline failure keeps today's behaviour even if a reason rides along", async () => {
    await typedCard(threw({ error: "Não conseguimos concluir o pagamento.", code: "PAYMENT_UNAVAILABLE", declineReason: "INVALID_CARD" }));
    await press();

    await refusedBesideTheCard("Não conseguimos concluir o pagamento.");
    expect(field("card-cvv").getAttribute("aria-invalid")).not.toBe("true");
  });
});

describe("a thrown decline keeps the order it was charged on (FUT-6219, round 4)", () => {
  // The server records no card outcome for a thrown decline, so it never closed the order:
  // the next press must go against the SAME one, not mint a second.
  it.each([
    ["INSUFFICIENT_FUNDS", "Não havia saldo ou limite"],
    ["CARD_DECLINED", "Seu banco não autorizou o pagamento e nada foi cobrado."],
  ] as const)("a thrown %s: two presses, one createOrder, the reason's own sentence", async (declineReason, sentence) => {
    const client = threw({ error: SERVER_MESSAGE, code: "CARD_DECLINED", declineReason });
    const { createOrder } = await typedCard(client);
    await press();

    await refusedBesideTheCard(sentence);
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await press();

    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(1);
  });
});
