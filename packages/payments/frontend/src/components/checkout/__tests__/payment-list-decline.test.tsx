// @vitest-environment jsdom
/**
 * FUT-4401 — a refused card leaves the buyer with a message and a way on.
 *
 * Every ending of the card submit — a refusal at once (whatever `retriable`
 * says), a refusal after the charge was accepted, a charge that never got an
 * answer, the wait running out — leaves a sentence on screen and a live
 * control. A refusal is said BESIDE the card form, never by swapping the list
 * for a status screen, and what the buyer typed stays except the CVV, which is
 * flagged when the refusal is about the card's data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

import { SETTLE_MS } from "../list/reveal-row";
import type { CheckoutListNudge } from "../list/types";
import { CHARGE_WINDOW_MS } from "../list/use-list-charge";
import type { ChargeOutcome, CreateOrderRequest, CreateOrderResult } from "../types";
import { SAVED_VISA, installApple, onPageStore, orderFor, renderList, stubClient, uninstallWallets, walletStore } from "./list-harness";

const payButton = (): HTMLButtonElement => screen.getByTestId("list-pay") as HTMLButtonElement;
const field = (testId: string): HTMLInputElement => {
  const node = screen.getByTestId(testId);
  return (node instanceof HTMLInputElement ? node : node.querySelector("input")) as HTMLInputElement;
};

const reason = (): string | null => screen.queryByTestId("list-blocked-reason")?.textContent ?? null;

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
  uninstallWallets();
  cleanup();
});

/** A buyer with no saved card, the card typed in full. */
async function typedCard(client = stubClient(), createOrder = recordingCreateOrder(), list?: { nudges: CheckoutListNudge[] }) {
  renderList({ config: onPageStore(), client, createOrder, ...(list ? { list } : {}) });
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

describe("a refusal at once is said beside the card (FUT-4401)", () => {
  it("20007 — INVALID_CARD, retriable:false — keeps the order, the card but the CVV, and flags the CVV", async () => {
    const { client, createOrder } = await typedCard(refusedWith({ declineReason: "INVALID_CARD", retriable: false }));
    await press();

    await refusedBesideTheCard(INVALID_CARD_SENTENCE);
    expect(field("card-number").value).toBe("4111 1111 1111 1111");
    expect(field("card-holder").value).toBe("ANA TESTE");
    expect(field("card-expiry").value).toBe("12/40");
    expect(field("card-cvv").value).toBe("");
    expect(field("card-cvv").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Informe o CVV.")).toBeTruthy();

    // The pay button comes back: the CVV typed again, it is live, and the
    // corrected card goes against the SAME order — the server kept it open.
    expect(payButton().getAttribute("aria-busy")).not.toBe("true");
    fireEvent.change(field("card-cvv"), { target: { value: "321" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    client.charge.mockResolvedValue({ ok: true, data: { status: "PAID" } } as never);
    await press();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(client.charge).toHaveBeenLastCalledWith(expect.objectContaining({ orderId: "o-card" }));
  });

  it("retriable:true — the same card may be tried again on the same order", async () => {
    const { client, createOrder } = await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();

    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    // Not a card-data refusal: nothing is flagged, though the CVV is not kept.
    expect(field("card-cvv").value).toBe("");
    expect(field("card-cvv").getAttribute("aria-invalid")).not.toBe("true");
    await waitFor(() => expect(screen.queryByText("Informe o CVV.")).toBeNull());
    // The button is live again at once, with no reason under it.
    await waitFor(() => expect(payButton().disabled).toBe(false));
    expect(reason()).toBeNull();
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await press();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it("retriable unset — the server closed the order, so the next press raises a fresh one", async () => {
    const { client, createOrder } = await typedCard(refusedWith({ declineReason: "CARD_DECLINED" }));
    await press();

    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await press();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(2);
  });

  it("a refusal with no classification still says the card did not pay", async () => {
    await typedCard(refusedWith({}));
    await press();

    await refusedBesideTheCard("O pagamento não foi aprovado e nada foi cobrado.");
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });
});

const ANOTHER_CARD_SENTENCE = "Não foi possível pagar com este cartão e nada foi cobrado. Use outro cartão ou outra forma de pagamento.";

describe("a refusal the same card may not answer again leaves it unready (FUT-4401, FUT-1145)", () => {
  it("a typed card refused retriable:false, not about its data, is cleared but its holder — the CVV alone cannot resend it", async () => {
    const { client, createOrder } = await typedCard(refusedWith({ declineReason: "PROVIDER_ERROR", retriable: false }));
    await press();

    // Never "Tente de novo" for a card that may not go again.
    await refusedBesideTheCard(ANOTHER_CARD_SENTENCE);
    expect(screen.getByTestId("card-error").textContent).not.toContain("Tente de novo");
    await waitFor(() => expect(field("card-number").value).toBe(""));
    expect(field("card-expiry").value).toBe("");
    expect(field("card-cvv").value).toBe("");
    expect(field("card-holder").value).toBe("ANA TESTE");
    expect(reason()).toBe("Escolha outro cartão ou Pix.");

    // The CVV typed again is not enough: the refused card is gone.
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(reason()).toBe("Escolha outro cartão ou Pix."));
    expect(payButton().disabled).toBe(true);

    // Another card goes, on a fresh order: the server closed the refused one.
    fireEvent.change(field("card-number"), { target: { value: "5555 5555 5555 4444" } });
    fireEvent.change(field("card-expiry"), { target: { value: "11/39" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    client.charge.mockResolvedValue({ ok: true, data: { status: "PAID" } } as never);
    await press();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(2));
    expect(createOrder).toHaveBeenCalledTimes(2);
  });

  it("a saved card refused retriable:false is unselected — one tap cannot charge it again", async () => {
    const client = stubClient([SAVED_VISA]);
    client.charge.mockResolvedValue({ ok: true, data: { status: "FAILED", declineReason: "FRAUD_SUSPECTED", retriable: false } } as never);
    renderList({ config: onPageStore(), client, createOrder: recordingCreateOrder(), list: { lastMethod: "CARD" } });
    const chip = (): HTMLElement => screen.getByTestId(`list-card-${SAVED_VISA.id}`);
    await waitFor(() => expect(chip().getAttribute("aria-checked")).toBe("true"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await press();

    const alert = await screen.findByTestId("card-error");
    expect(alert.textContent).toContain("O banco bloqueou esta compra por segurança e nada foi cobrado.");
    await waitFor(() => expect(chip().getAttribute("aria-checked")).toBe("false"));
    expect(reason()).toBe("Escolha outro cartão ou Pix.");
    expect(payButton().disabled).toBe(true);
    expect(client.charge).toHaveBeenCalledTimes(1);
  });

  it("without Pix on offer the button asks for another card only", async () => {
    const client = refusedWith({ declineReason: "PROVIDER_ERROR", retriable: false });
    renderList({ config: onPageStore({ methods: ["CARD"] }), client, createOrder: recordingCreateOrder() });
    await waitFor(() => expect(screen.getByTestId("card-number")).toBeTruthy());
    fireEvent.change(field("card-number"), { target: { value: "4111 1111 1111 1111" } });
    fireEvent.change(field("card-holder"), { target: { value: "ANA TESTE" } });
    fireEvent.change(field("card-expiry"), { target: { value: "12/40" } });
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await press();

    await refusedBesideTheCard(ANOTHER_CARD_SENTENCE);
    await waitFor(() => expect(reason()).toBe("Escolha outro cartão."));
  });
});

describe("the pay button is live again after a refusal that kept the card (FUT-4401)", () => {
  it("a press with the cleared CVV charges nothing: it flags the CVV and puts the focus there", async () => {
    const { client, createOrder } = await typedCard(refusedWith({ declineReason: "CARD_DECLINED" }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    expect(field("card-cvv").value).toBe("");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    const focusesBefore = focusedOn.mock.contexts.length;

    fireEvent.click(payButton());

    await waitFor(() => expect(screen.getByText("Informe o CVV.")).toBeTruthy());
    expect(field("card-cvv").getAttribute("aria-invalid")).toBe("true");
    expect(focusedOn.mock.contexts.slice(focusesBefore)).toContain(field("card-cvv"));
    // No 5-second bar, no new order, no second charge.
    await waitFor(() => expect(screen.queryByTestId("list-charge-bar")).toBeNull());
    expect(client.charge).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledTimes(1);
  });

  it("the CVV typed again takes the focus to Pagar — the CPF is already there (FUT-7560)", async () => {
    const { client } = await typedCard(refusedWith({ declineReason: "CARD_DECLINED" }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    const focusesBefore = focusedOn.mock.contexts.length;

    fireEvent.change(field("card-cvv"), { target: { value: "321" } });

    await waitFor(() => expect(focusedOn.mock.contexts.slice(focusesBefore)).toContain(payButton()));
    expect(focusedOn.mock.contexts.slice(focusesBefore)).not.toContain(field("card-cvv"));
    // Focused, not pressed: nothing more is charged until the buyer presses it.
    expect(client.charge).toHaveBeenCalledTimes(1);
  });

  it("20007 — the button is live at once, with no reason under it", async () => {
    await typedCard(refusedWith({ declineReason: "INVALID_CARD", retriable: false }));
    await press();
    await refusedBesideTheCard(INVALID_CARD_SENTENCE);
    await waitFor(() => expect(payButton().disabled).toBe(false));
    expect(reason()).toBeNull();
  });
});

describe("the other endings of the card submit (FUT-4401)", () => {
  it("a refusal after the charge was accepted ends the wait beside the card, on a fresh order next", async () => {
    const client = stubClient();
    client.charge.mockResolvedValue({ ok: true, data: { status: "AWAITING_PAYMENT" } } as never);
    client.getStatus.mockResolvedValue({ ok: true, data: "FAILED" } as never);
    const { createOrder } = await typedCard(client);
    await press();

    await refusedBesideTheCard("O pagamento não foi aprovado e nada foi cobrado.");
    fireEvent.change(field("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(payButton().disabled).toBe(false));
    client.charge.mockResolvedValue({ ok: true, data: { status: "PAID" } } as never);
    await press();
    await waitFor(() => expect(createOrder).toHaveBeenCalledTimes(2));
  });

  it("a charge that failed without an answer (!ok) is brought into view and focused, and the button stays", async () => {
    const client = stubClient();
    client.charge.mockResolvedValue({ ok: false, error: "Não conseguimos falar com o pagamento." } as never);
    await typedCard(client);
    await press();

    await refusedBesideTheCard("Não conseguimos falar com o pagamento.");
    // Nothing was refused, so the card is untouched and the button live at once.
    expect(field("card-cvv").value).toBe("123");
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });

  it("the wait running out ends on the confirmation screen's own ending, with a way back", async () => {
    const client = stubClient();
    client.charge.mockResolvedValue({ ok: true, data: { status: "AWAITING_PAYMENT" } } as never);
    await typedCard(client);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(payButton());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHARGE_WINDOW_MS);
    });
    await screen.findByTestId("card-processing");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(91_000);
    });
    vi.useRealTimers();

    await screen.findByTestId("payment-awaiting-timeout");
    expect(screen.getByTestId("payment-awaiting-timeout").textContent).toContain("não pague de novo");
    await waitFor(() => expect(screen.queryByTestId("card-poll-timeout")).toBeNull());
    const back = screen.getByTestId("payment-back-to-menu") as HTMLButtonElement;
    expect(back.disabled).toBe(false);
    expect(screen.getByTestId("payment-check-again")).toBeTruthy();
  });
});

/**
 * FUT-7610: the refusal must be readable on a phone, clear of the pay bar as
 * MEASURED. The CPF block in the bar (FUT-7528) makes the bar ~390 px tall at
 * 320x568, and the fixed 96 px scroll margin the notice had left it behind
 * the bar. jsdom has no layout: the boxes are placed by test id.
 */
describe("the refusal kept clear of the pinned bar (FUT-7610)", () => {
  const SCREEN = 568;
  const restores: (() => void)[] = [];
  afterEach(() => restores.splice(0).forEach((restore) => restore()));
  function laidOut(bar: { top: number; bottom: number; left: number; right: number }, notice = { top: 400, bottom: 500, left: 16, right: 304 }) {
    const height = vi.spyOn(window, "innerHeight", "get").mockReturnValue(SCREEN);
    restores.push(() => height.mockRestore());
    const boxes = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const id = this.getAttribute("data-testid");
      const at = id === "list-pay-bar" ? bar : id === "charge-failure" ? notice : null;
      if (!at) return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      return { ...at, width: at.right - at.left, height: at.bottom - at.top, x: at.left, y: at.top, toJSON: () => ({}) } as DOMRect;
    });
    restores.push(() => boxes.mockRestore());
  }
  /** The scroll calls made on the notice, each with the bottom margin it had then. */
  function noticeScrolls(): { options: unknown; margin: string }[] {
    const notice = screen.getByTestId("charge-failure");
    return scrolled.mock.calls.flatMap((call, index) =>
      scrolled.mock.contexts[index] === notice ? [{ options: call[0], margin: margins[index] ?? "" }] : [],
    );
  }
  const margins: string[] = [];
  beforeEach(() => {
    margins.length = 0;
    scrolled.mockImplementation(function (this: HTMLElement) {
      margins.push(this.style.scrollMarginBottom);
    });
  });

  it("at 320x568 the notice's bottom is scrolled above the measured bar's top, smoothly", async () => {
    laidOut({ top: 178, bottom: SCREEN, left: 0, right: 320 });
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    // The bar hides the bottom 390 px; the notice keeps the 8 px gap above it.
    expect(noticeScrolls()).toEqual([{ options: { block: "nearest", behavior: "smooth" }, margin: "398px" }]);
    expect(screen.getByTestId("charge-failure").style.scrollMarginBottom).toBe("");
  });

  /**
   * FUT-7610 R4, on the storefront at 320x568: the bar takes its height back in
   * the frame the refusal is drawn and the smooth scroll stops short, leaving
   * 98 px of the notice under the bar. Once the scroll has ended the notice is
   * measured again and scrolled clear at once.
   */
  function stopsShortWhileTheBarGrows(bar: { top: number }, notice: { top: number; bottom: number }) {
    scrolled.mockImplementation(function (this: HTMLElement, options?: ScrollIntoViewOptions) {
      margins.push(this.style.scrollMarginBottom);
      if (this.getAttribute("data-testid") !== "charge-failure" || options?.behavior !== "smooth") return;
      Object.assign(notice, { top: 250, bottom: 350 });
      bar.top = 216;
    });
  }

  /** A smooth scroll that reaches its target: the notice's bottom well above the bar. */
  function landsClear(notice: { top: number; bottom: number }) {
    scrolled.mockImplementation(function (this: HTMLElement) {
      margins.push(this.style.scrollMarginBottom);
      if (this.getAttribute("data-testid") === "charge-failure") Object.assign(notice, { top: 150, bottom: 250 });
    });
  }

  it("a smooth scroll cut short while the bar grows is corrected at once when the scroll ends", async () => {
    const bar = { top: 300, bottom: SCREEN, left: 0, right: 320 };
    const notice = { top: 400, bottom: 500, left: 16, right: 304 };
    laidOut(bar, notice);
    stopsShortWhileTheBarGrows(bar, notice);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    expect(noticeScrolls()).toEqual([{ options: { block: "nearest", behavior: "smooth" }, margin: "276px" }]);
    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });
    // Measured again: the bar now hides the bottom 352 px, plus the 8 px gap.
    expect(noticeScrolls()).toEqual([
      { options: { block: "nearest", behavior: "smooth" }, margin: "276px" },
      { options: { block: "nearest" }, margin: "360px" },
    ]);
  });

  it("with no scroll end from the browser the notice is corrected when the settle window ends", async () => {
    const bar = { top: 300, bottom: SCREEN, left: 0, right: 320 };
    const notice = { top: 400, bottom: 500, left: 16, right: 304 };
    laidOut(bar, notice);
    stopsShortWhileTheBarGrows(bar, notice);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    // The clock stays faked past the refusal: the settle window's timer is set when the refusal is drawn.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(payButton());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHARGE_WINDOW_MS);
    });
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    expect(noticeScrolls()).toHaveLength(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SETTLE_MS);
    });
    expect(noticeScrolls()).toEqual([
      { options: { block: "nearest", behavior: "smooth" }, margin: "276px" },
      { options: { block: "nearest" }, margin: "360px" },
    ]);
  });

  it("a smooth scroll that lands clear of the bar is left as it is", async () => {
    const bar = { top: 300, bottom: SCREEN, left: 0, right: 320 };
    const notice = { top: 400, bottom: 500, left: 16, right: 304 };
    laidOut(bar, notice);
    landsClear(notice);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });
    expect(noticeScrolls()).toHaveLength(1);
  });

  it("with the bar beside it (a computer's column) the notice is centred as before", async () => {
    laidOut({ top: 120, bottom: SCREEN, left: 800, right: 1256 });
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    expect(noticeScrolls()).toEqual([{ options: { block: "center", behavior: "smooth" }, margin: "" }]);
  });

  /** The refusal as tall as it draws at 320 px (264 px), and the room above the bar only 178 px. */
  const TALL_NOTICE = { top: 400, bottom: 664, left: 16, right: 304 };

  it("at 320x568 a notice taller than the room above the bar lets the bar go, and is centred whole", async () => {
    laidOut({ top: 178, bottom: SCREEN, left: 0, right: 320 }, TALL_NOTICE);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    const bar = screen.getByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("sticky"));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    // In the page flow, the bar covers nothing: the notice is centred as it was before the CPF moved into the bar.
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await waitFor(() => expect(noticeScrolls()).toEqual([{ options: { block: "center", behavior: "smooth" }, margin: "" }]));
  });

  // 390 px (69% of the screen) and 428 px (75%: between the 72% re-stick share and the 80% unstick one, as the bar is with the host's lines).
  it.each([178, 140])("pins the bar again on the buyer's next choice (bar top %i)", async (top) => {
    laidOut({ top, bottom: SCREEN, left: 0, right: 320 }, TALL_NOTICE);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    const bar = screen.getByTestId("list-pay-bar");
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    fireEvent.click(screen.getByTestId("list-option-PIX-radio"));
    await waitFor(() => expect(getComputedStyle(screen.getByTestId("list-pay-bar")).position).toBe("sticky"));
  });

  it("leaves a bar the share had already let go in the page flow after the buyer's choice (82% of the screen)", async () => {
    laidOut({ top: 100, bottom: SCREEN, left: 0, right: 320 }, TALL_NOTICE);
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    const bar = screen.getByTestId("list-pay-bar");
    await waitFor(() => expect(getComputedStyle(bar).position).toBe("static"));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    fireEvent.click(screen.getByTestId("list-option-PIX-radio"));
    await screen.findByTestId("list-option-PIX-radio");
    expect(getComputedStyle(screen.getByTestId("list-pay-bar")).position).toBe("static");
  });

  it("pins the bar again when a wallet's refusal is cleared by a fresh press, with nothing typed", async () => {
    laidOut({ top: 178, bottom: SCREEN, left: 0, right: 320 }, TALL_NOTICE);
    const { sessions } = installApple();
    const client = stubClient();
    client.chargeWallet.mockRejectedValue(new Error("Failed to fetch"));
    const raise = vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => ({ ok: true, data: orderFor(input.method) }));
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: raise, list: { totalCents: 2700 }, validateApplePayMerchant: vi.fn(async () => ({ merchantSession: "ok" })) });
    const apple = await screen.findByRole("button", { name: "Pagar com Apple Pay" });
    await act(async () => {
      fireEvent.click(apple);
    });
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await screen.findByText(/^Não foi possível concluir o pagamento com o Apple Pay/);
    await waitFor(() => expect(getComputedStyle(screen.getByTestId("list-pay-bar")).position).toBe("static"));
    // The press clears the refusal before the sheet opens: nothing is left to read above the bar.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Pagar com Apple Pay" }));
    });
    await waitFor(() => expect(screen.queryByTestId("charge-failure")).toBeNull());
    await waitFor(() => expect(getComputedStyle(screen.getByTestId("list-pay-bar")).position).toBe("sticky"));
  });
});

/**
 * FUT-7610 R5, on the storefront at 320x568: a returning buyer's card is
 * refused, and the buyer taps Pix. The refusal (264 px) moves into the Pix row,
 * and that row (368 px) is taller than the 311 px of room above the bar, so the row's reveal puts
 * its top (the radio and "Pix") at the top of the screen. The notice drawn
 * again inside it must not scroll the row's label off the screen.
 *
 * jsdom has no layout. This is a small page: boxes are page positions minus
 * the scroll, the bar is fixed, `scrollIntoView` moves the scroll the way the
 * browser does, and a smooth scroll lands later than an instant one, as it
 * does on a phone.
 */
/** The host's cheaper-method nudge in the bar (FUT-4416): it chooses Pix as the radio would. */
const TO_PIX: CheckoutListNudge = { id: "to-pix", text: "No Pix fica", amountLabel: "R$ 126,75", action: { label: "Pagar com Pix", choose: { method: "PIX" } } };

describe("the row chosen after a refusal keeps its label on screen (FUT-7610 R5)", () => {
  const SCREEN = 568;
  const BAR_TOP = 311;
  const restores: (() => void)[] = [];
  afterEach(() => restores.splice(0).forEach((restore) => restore()));

  /** A page whose scroll the stubs move; returns where an element is on screen. */
  function smallPage() {
    const scroll = { y: 0 };
    const zero = { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    /** Page positions, by what the element is. */
    const placeOf = (element: Element): { top: number; bottom: number } | null => {
      const id = element.getAttribute("data-testid");
      if (id === "list-option-PIX") return { top: 1200, bottom: 1568 };
      if (id !== "charge-failure") return null;
      // Under the card's fields first; in the Pix row once the buyer chose it.
      return element.closest('[data-testid="list-option-PIX"]') ? { top: 1300, bottom: 1564 } : { top: 900, bottom: 1081 };
    };
    const height = vi.spyOn(window, "innerHeight", "get").mockReturnValue(SCREEN);
    const boxes = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "list-pay-bar") {
        return { top: BAR_TOP, bottom: SCREEN, left: 0, right: 320, width: 320, height: SCREEN - BAR_TOP, x: 0, y: BAR_TOP, toJSON: () => ({}) } as DOMRect;
      }
      const at = placeOf(this);
      if (!at) return zero;
      const top = at.top - scroll.y;
      return { top, bottom: at.bottom - scroll.y, left: 16, right: 304, width: 288, height: at.bottom - at.top, x: 16, y: top, toJSON: () => ({}) } as DOMRect;
    });
    restores.push(() => height.mockRestore(), () => boxes.mockRestore());
    scrolled.mockImplementation(function (this: HTMLElement, options?: ScrollIntoViewOptions) {
      const at = placeOf(this);
      if (!at) return;
      const marginBottom = parseFloat(this.style.scrollMarginBottom) || 0;
      const target =
        options?.block === "start"
          ? at.top
          : at.bottom - scroll.y > SCREEN - marginBottom
            ? at.bottom - (SCREEN - marginBottom)
            : at.top < scroll.y
              ? at.top
              : scroll.y;
      if (options?.behavior !== "smooth") {
        scroll.y = target;
        return;
      }
      setTimeout(() => {
        scroll.y = target;
        window.dispatchEvent(new Event("scrollend"));
      }, 100);
    });
    return { labelTop: () => 1200 - scroll.y };
  }

  /** Refused, then Pix chosen by `choosePix`; where the Pix row's label ends, once every scroll and settle is over. */
  async function refusedThenPix(choosePix: () => void): Promise<number> {
    const layout = smallPage();
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }), recordingCreateOrder(), { nudges: [TO_PIX] });
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    // The clock is faked from the tap: the smooth scrolls, the row's frame and both settles run on it.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    choosePix();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SETTLE_MS + 200);
    });
    expect(screen.getByTestId("charge-failure").closest('[data-testid="list-option-PIX"]')).not.toBeNull();
    return layout.labelTop();
  }

  it("a returning buyer's refusal, then Pix: the Pix row's label stays on screen", async () => {
    const label = await refusedThenPix(() => fireEvent.click(screen.getByTestId("list-option-PIX-radio")));
    expect(label).toBeGreaterThanOrEqual(0);
    expect(label).toBeLessThan(BAR_TOP);
  });

  it("Pix chosen through the bar's \"Pagar com Pix\" nudge keeps its label on screen as the radio does", async () => {
    const label = await refusedThenPix(() => fireEvent.click(screen.getByTestId("list-nudge-to-pix-action")));
    expect(label).toBeGreaterThanOrEqual(0);
    expect(label).toBeLessThan(BAR_TOP);
  });
});

/** FUT-7610 R4 F3: the refusal's settle ends with its notice, so no check outlives it. */
describe("the refusal's settle stops with its notice (FUT-7610)", () => {
  const undo: (() => void)[] = [];
  afterEach(() => undo.splice(0).forEach((restore) => restore()));

  /** A notice the pinned bar covers, that no scroll moves. */
  function coveredNotice(): void {
    const bar = { top: 300, bottom: 568, left: 0, right: 320 };
    const notice = { top: 400, bottom: 500, left: 16, right: 304 };
    const screenHeight = vi.spyOn(window, "innerHeight", "get").mockReturnValue(568);
    const measured = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const id = this.getAttribute("data-testid");
      const at = id === "list-pay-bar" ? bar : id === "charge-failure" ? notice : null;
      if (!at) return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
      return { ...at, width: at.right - at.left, height: at.bottom - at.top, x: at.left, y: at.top, toJSON: () => ({}) } as DOMRect;
    });
    undo.push(() => screenHeight.mockRestore(), () => measured.mockRestore());
  }

  it("a scroll that ends after the list is gone corrects nothing", async () => {
    coveredNotice();
    await typedCard(refusedWith({ declineReason: "CARD_DECLINED", retriable: true }));
    await press();
    await refusedBesideTheCard("Seu banco não autorizou o pagamento e nada foi cobrado.");
    const notice0 = screen.getByTestId("charge-failure");
    const onNotice = (): number => scrolled.mock.contexts.filter((context) => context === notice0).length;
    expect(onNotice()).toBe(1);
    cleanup();
    act(() => {
      window.dispatchEvent(new Event("scrollend"));
    });
    // Still covered (the stubbed notice never moved), and still not scrolled again.
    expect(onNotice()).toBe(1);
  });
});

