// @vitest-environment jsdom
/**
 * FUT-3995 — choosing Pix or Cartão with no CPF takes the buyer to the CPF.
 *
 *  - A buyer with no valid CPF who taps an online row whose chain needs it
 *    gets the focus in the CPF, which lands in the bottom bar (FUT-7528),
 *    scrolled into view.
 *  - A buyer with a CPF on file, or one the row's chain does not need, keeps
 *    the focus where it was.
 *  - A preselected option at load moves neither the focus nor the scroll.
 *  - A choice made from the keyboard (the arrows walking the group, Space)
 *    keeps the focus in the radio group.
 *  - Tapping the online row already chosen (a preselected last method) takes
 *    the buyer to the CPF too: it is a deliberate tap, not the load.
 *  - A door row (Dinheiro, Maquininha) is paid at the door and moves nothing.
 *
 * FUT-7560 — the card is typed first and the CPF last (owner's pick q3 A):
 *
 *  - A card row that opens a new card's fields (the debit row, or the credit
 *    row with no saved card) keeps the focus where it was on the tap; a saved
 *    card still goes to the CPF.
 *  - The CVV completing a card otherwise valid moves the focus to the CPF in
 *    the bar while it is still to type — empty or not valid — or first to the
 *    debit card's billing address while a field of it is empty.
 *  - With the CPF valid or on file the CVV takes the focus to "Pagar", and a
 *    complete CPF no longer jumps to the card number (FUT-4080's advance is gone).
 *
 * FUT-7528 round 1 (U1) — the same under React's StrictMode, as a host's dev
 * build runs it: the CPF field opening in the bar never takes the focus by
 * itself. Its keyboard's re-entry ran again when StrictMode re-ran its mount
 * effects, and put the buyer in the CPF before any card field was typed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { StrictMode } from "react";

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

import type { CheckoutBillingAddress, CheckoutDoorOption } from "../list/types";
import { CHARGE_WINDOW_MS } from "../list/use-list-charge";
import type { CheckoutCustomerField, CheckoutProviderConfig, CreateOrderRequest, CreateOrderResult } from "../types";
import { SAVED_VISA, listFlow, onPageStore, orderFor, renderList, stubClient } from "./list-harness";

const scrolled = vi.fn();
const nativeScroll = Element.prototype.scrollIntoView;

// A raised order is parked in `sessionStorage` (FUT-1140); one test's must not resume in the next.
beforeEach(() => {
  window.sessionStorage.clear();
  scrolled.mockClear();
  Element.prototype.scrollIntoView = scrolled;
});
afterEach(() => {
  Element.prototype.scrollIntoView = nativeScroll;
  cleanup();
});

const radio = (testId: string): HTMLInputElement => screen.getByTestId(`${testId}-radio`) as HTMLInputElement;
/** The CPF's own `<input>` — the test id may sit on the input or on its wrapper. */
const cpfInput = (): HTMLInputElement => {
  const field = screen.getByTestId("list-buyer-taxId");
  return field.tagName === "INPUT" ? (field as HTMLInputElement) : (field.querySelector("input") as HTMLInputElement);
};
/** A tap or a click: a pointer goes down, then the radio is clicked. */
const tap = (target: HTMLElement): void => {
  fireEvent.pointerDown(target);
  fireEvent.click(target);
};
/** The arrows walking the radio group: a key goes down, then the radio is checked. */
const arrowTo = (target: HTMLElement): void => {
  fireEvent.keyDown(target, { key: "ArrowDown" });
  fireEvent.click(target);
};

/** Space on the focused radio: a key goes down, then the browser clicks the radio. */
const spaceOn = async (target: HTMLElement): Promise<void> => {
  // Called through the prototype, as payment-list-lazy does: the flakiness rule's fixer loops on a bare `.focus()` in an act().
  await act(async () => HTMLElement.prototype.focus.call(target));
  await waitFor(() => expect(document.activeElement).toBe(target));
  fireEvent.keyDown(target, { key: " ", code: "Space" });
  fireEvent.keyUp(target, { key: " ", code: "Space" });
  fireEvent.click(target);
};

/** The billing address the bank checks — without it no debit row is drawn. */
const ADDRESS: CheckoutBillingAddress = { street: "Av. Brigadeiro Faria Lima", number: "1384", city: "São Paulo", regionCode: "SP", postalCode: "01452-002" };

/** A store whose provider has debit on, so "Cartão de débito" is drawn under the credit card. */
function debitStore(): CheckoutProviderConfig {
  const config = onPageStore();
  return { ...config, chain: config.chain?.map((link) => ({ ...link, debit: true })) };
}

/** A client that can open a 3-D Secure session — the debit row is drawn only beside one. */
function debitClient() {
  return {
    ...stubClient([]),
    threeDSecureSession: vi.fn(async () => ({
      ok: true as const,
      data: { provider: "stubpay", session: "stub-3ds-session", expiresAt: 1_800_000_000_000, environment: "SANDBOX" as const },
    })),
  };
}

function door(overrides: Partial<CheckoutDoorOption> = {}): CheckoutDoorOption {
  return { id: "cash", label: "Dinheiro", action: "Enviar pedido", blocked: "Diga se precisa de troco.", onSend: vi.fn(), ...overrides };
}

/** Only the CARD needs a CPF at this store; Pix does not. */
const CPF_FOR_CARD: CheckoutCustomerField[] = [{ key: "taxId", type: "CPF", required: true, methods: ["CARD"] }];

describe("choosing an online row with no CPF (FUT-3995)", () => {
  it("focuses the CPF in the bar and scrolls it into view when Pix is tapped", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-PIX"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    expect(scrolled).toHaveBeenCalled();
    expect(scrolled.mock.contexts).toContain(screen.getByTestId("list-cpf"));
  });

  it("focuses the CPF in the bar when Cartão de crédito is tapped with a saved card", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    expect(scrolled).toHaveBeenCalled();
  });

  it("focuses it when the buyer taps the online row already chosen — a preselected last method", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { lastMethod: "PIX" } });
    await screen.findByTestId("payment-list");
    const pix = radio("list-option-PIX");
    await waitFor(() => expect(pix.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    tap(pix);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    expect(pix.checked).toBe(true);
    expect(scrolled.mock.contexts).toContain(screen.getByTestId("list-cpf"));
  });

  it("focuses it for a CPF typed that is not valid", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    // Chosen from the keyboard first, so the field is in the bar with the focus still in the group.
    arrowTo(radio("list-option-CARD"));
    fireEvent.change(await screen.findByTestId("list-buyer-taxId"), { target: { value: "111.111.111-1" } });
    tap(radio("list-option-PIX"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });
});

describe("the focus stays where it was (FUT-3995)", () => {
  it("for a buyer with a CPF on file who taps Pix", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    const pix = radio("list-option-PIX");
    tap(pix);
    await waitFor(() => expect(pix.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("once the CPF typed is valid", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const pix = radio("list-option-PIX");
    arrowTo(pix);
    fireEvent.change(await screen.findByTestId("list-buyer-taxId"), { target: { value: "529.982.247-25" } });
    tap(pix);
    await waitFor(() => expect(pix.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("for a row whose chain asks no CPF", async () => {
    renderList({ config: onPageStore({ customerSchema: CPF_FOR_CARD }), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const pix = radio("list-option-PIX");
    tap(pix);
    await waitFor(() => expect(pix.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("for a choice made from the keyboard — the arrows walking the group", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    arrowTo(card);
    await waitFor(() => expect(card.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
    // A tap after the keys is the buyer's own choice again.
    tap(radio("list-option-PIX"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("for a choice made from the keyboard — Space on a radio of the group", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    await spaceOn(card);
    await waitFor(() => expect(card.checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(card));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("for Space on the online row already chosen", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { lastMethod: "PIX" } });
    await screen.findByTestId("payment-list");
    const pix = radio("list-option-PIX");
    await waitFor(() => expect(pix.checked).toBe(true));
    await spaceOn(pix);
    expect(pix.checked).toBe(true);
    await waitFor(() => expect(document.activeElement).toBe(pix));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it.each([
    ["Dinheiro", "cash"],
    ["Maquininha", "reader"],
  ])("for a door row — %s is paid at the door", async (label, id) => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { door: [door({ id, label })] } });
    await screen.findByTestId("payment-list");
    const row = radio(`list-door-${id}`);
    tap(row);
    await waitFor(() => expect(row.checked).toBe(true));
    // Tapped again, chosen: still nothing.
    tap(row);
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("for an option preselected at load: neither the focus nor the scroll moves", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { lastMethod: "PIX" } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(radio("list-option-PIX").checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("for the card's fields opened at load by a last card the buyer did not save (FUT-4317)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { lastMethod: "CARD" } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(radio("list-option-CARD").checked).toBe(true));
    await screen.findByTestId("card-number");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

    it("for a sole option chosen at load", async () => {
    renderList({ config: onPageStore({ methods: ["PIX"] }), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(radio("list-option-PIX").checked).toBe(true));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });
});

/** Type a whole card, the CVV last, as the buyer does — each field one change. */
function typeCard(cvv = "123"): void {
  fireEvent.change(screen.getByTestId("card-number"), { target: { value: "4242 4242 4242 4242" } });
  fireEvent.change(screen.getByTestId("card-holder"), { target: { value: "ANA TESTE" } });
  fireEvent.change(screen.getByTestId("card-expiry"), { target: { value: "12/40" } });
  fireEvent.change(screen.getByTestId("card-cvv"), { target: { value: cvv } });
}

/** A card field's own `<input>`. */
const cardInput = (testId: string): HTMLInputElement => {
  const field = screen.getByTestId(testId);
  return field.tagName === "INPUT" ? (field as HTMLInputElement) : (field.querySelector("input") as HTMLInputElement);
};

/** Put the focus in a card field, as a tap there does. */
async function focusField(testId: string): Promise<void> {
  await act(async () => HTMLElement.prototype.focus.call(cardInput(testId)));
}

describe("the card typed first, the CPF last (FUT-7560)", () => {
  it("keeps the focus where it was when Cartão de crédito opens the card's fields", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    tap(card);
    await waitFor(() => expect(card.checked).toBe(true));
    await screen.findByTestId("card-number");
    await screen.findByTestId("list-bar-cpf");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("keeps the focus where it was when Cartão de débito is tapped", async () => {
    renderList({ config: debitStore(), client: debitClient(), taxIdOnFile: false, list: { billingAddress: ADDRESS } });
    await screen.findByTestId("payment-list");
    const debit = radio("list-option-CARD-DEBIT");
    tap(debit);
    await waitFor(() => expect(debit.checked).toBe(true));
    await screen.findByTestId("card-number");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("moves to the CPF in the bar once the CVV completes the card", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    expect(scrolled.mock.contexts).toContain(screen.getByTestId("list-cpf"));
  });

  it("moves to the CPF when the one typed there is not valid", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    fireEvent.change(await screen.findByTestId("list-buyer-taxId"), { target: { value: "111.111.111-1" } });
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("moves at the CVV's last digit only — not on a CVV still short", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard("12");
    await waitFor(() => expect(document.activeElement).toBe(cardInput("card-cvv")));
    fireEvent.change(screen.getByTestId("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("stays on the CVV while the rest of the card is not valid", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    fireEvent.change(screen.getByTestId("card-number"), { target: { value: "4242 4242 4242" } });
    fireEvent.change(screen.getByTestId("card-cvv"), { target: { value: "123" } });
    await waitFor(() => expect(document.activeElement).toBe(cardInput("card-cvv")));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("moves to Pagar once the CPF typed is valid — no jump back to the CPF", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    fireEvent.change(await screen.findByTestId("list-buyer-taxId"), { target: { value: "529.982.247-25" } });
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect((screen.getByTestId("list-pay") as HTMLButtonElement).disabled).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("list-pay")));
  });

  it("moves to Pagar for a buyer with a CPF on file", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect((screen.getByTestId("list-pay") as HTMLButtonElement).disabled).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("list-pay")));
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
  });

  it("stays on the CVV while Pagar is held — the focus never lands on a disabled button", async () => {
    renderList({
      config: onPageStore(),
      client: stubClient([]),
      taxIdOnFile: true,
      buyer: { name: "Ana Teste" },
      list: { hold: { action: "Escolha o horário", reason: "Escolha o horário no passo 2." } },
    });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cardInput("card-cvv")));
    expect((screen.getByTestId("list-pay") as HTMLButtonElement).disabled).toBe(true);
    expect(scrolled.mock.contexts).not.toContain(screen.getByTestId("list-pay"));
  });

  it("keeps the focus where it was when the credit row showing a new card's fields is tapped again", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    tap(card);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    fireEvent.click(screen.getByTestId("list-card-new"));
    await screen.findByTestId("card-number");
    await act(async () => HTMLElement.prototype.blur.call(cpfInput()));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    const scrollsBefore = scrolled.mock.calls.length;
    tap(card);
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(card.checked).toBe(true);
    expect(scrolled.mock.calls.length).toBe(scrollsBefore);
  });

  it("goes to the CPF when the credit row showing a saved card is tapped again — nothing to type there", async () => {
    renderList({ config: onPageStore(), client: stubClient([SAVED_VISA]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    tap(card);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    await act(async () => HTMLElement.prototype.blur.call(cpfInput()));
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    tap(card);
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("keeps the focus in a complete CPF — no jump back to the card number", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
    // Pasted whole, the CPF cannot grow: it used to send the buyer to the card number.
    fireEvent.change(cpfInput(), { target: { value: "529.982.247-25" } });
    await waitFor(() => expect(cpfInput().value).toBe("529.982.247-25"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("takes a debit card to its empty billing address first, then leaves the CPF to it", async () => {
    renderList({ config: debitStore(), client: debitClient(), taxIdOnFile: false, list: { billingLookup: async () => null } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD-DEBIT"));
    await screen.findByTestId("debit-address-cep");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cardInput("debit-address-cep")));
  });

  it("takes a debit card to the CPF when the host gave its address", async () => {
    renderList({ config: debitStore(), client: debitClient(), taxIdOnFile: false, list: { billingAddress: ADDRESS } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD-DEBIT"));
    await screen.findByTestId("card-number");
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });
});

/** The list as a host's dev build draws it: inside React's StrictMode, which runs every mount effect twice. */
function renderStrict(host: Parameters<typeof listFlow>[0]) {
  return render(<StrictMode>{listFlow(host)}</StrictMode>);
}

/** A promise answered when the test says so: the saved cards that come back late. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  const answers: ((value: T) => void)[] = [];
  const promise = new Promise<T>((resolve) => {
    answers.push(resolve);
  });
  return { promise, resolve: (value) => answers.forEach((answer) => answer(value)) };
}

/** CPF and "Celular" both asked for the card: the CPF block and the asked one share the bar (FUT-7561). */
const CPF_AND_PHONE: CheckoutCustomerField[] = [
  { key: "taxId", type: "CPF", required: true },
  { key: "phone", type: "MOBILE", required: true },
];

describe("the card typed first under React's StrictMode (FUT-7528 U1)", () => {
  it("keeps the focus where it was when Cartão de crédito opens the card's fields", async () => {
    renderStrict({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    tap(card);
    await waitFor(() => expect(card.checked).toBe(true));
    await screen.findByTestId("card-number");
    await screen.findByTestId("list-bar-cpf");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("keeps it when the saved cards answer late and the row is tapped as soon as it is drawn", async () => {
    const client = stubClient([]);
    const late = deferred<(typeof SAVED_VISA)[]>();
    client.listInstruments.mockImplementation(() => late.promise);
    renderStrict({ config: onPageStore(), client, taxIdOnFile: false });
    await screen.findByTestId("payment-list-loading");
    await act(async () => late.resolve([]));
    const card = radio("list-option-CARD");
    tap(card);
    await screen.findByTestId("card-number");
    await screen.findByTestId("list-bar-cpf");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("keeps it with the CPF and the Celular both asked, then the CVV takes the buyer to the CPF", async () => {
    renderStrict({ config: onPageStore({ customerSchema: CPF_AND_PHONE }), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    const card = radio("list-option-CARD");
    tap(card);
    await screen.findByTestId("card-number");
    await screen.findByTestId("list-bar-cpf");
    await screen.findByTestId("list-bar-asked");
    await waitFor(() => expect(document.activeElement).toBe(document.body));
    expect(scrolled).not.toHaveBeenCalled();
    await focusField("card-cvv");
    typeCard();
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });

  it("still takes the buyer to the CPF when Pix is tapped — no card to type", async () => {
    renderStrict({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-PIX"));
    await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
  });
});

/** The CPF on file, the Celular asked only for the card: choosing the card adds the Celular under the CPF in the bar. */
const PHONE_FOR_CARD: CheckoutCustomerField[] = [
  { key: "taxId", type: "CPF", required: true },
  { key: "phone", type: "MOBILE", required: true, methods: ["CARD"] },
];

/** "Alterar" on the payer line: the CPF opens in the bar and takes the focus — the one time it should. */
async function revealCpf(): Promise<void> {
  fireEvent.click(await screen.findByTestId("list-payer-change"));
  await waitFor(() => expect(document.activeElement).toBe(cpfInput()));
}

describe("the CPF opened by 'Alterar' takes the focus once, not on every redraw (FUT-7528 round 2 F1)", () => {
  it("leaves the focus on the card row when choosing it adds the Celular under the CPF", async () => {
    renderList({ config: onPageStore({ customerSchema: PHONE_FOR_CARD }), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-PIX"));
    await revealCpf();
    const field = cpfInput();
    const card = radio("list-option-CARD");
    await act(async () => HTMLElement.prototype.focus.call(card));
    tap(card);
    await screen.findByTestId("list-bar-asked");
    await screen.findByTestId("card-number");
    // The same field, kept: it never left the bar, so it has nothing to take the focus for.
    expect(cpfInput()).toBe(field);
    await waitFor(() => expect(document.activeElement).toBe(card));
  });

  it("leaves it there under React's StrictMode too", async () => {
    renderStrict({ config: onPageStore({ customerSchema: PHONE_FOR_CARD }), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-PIX"));
    await revealCpf();
    const card = radio("list-option-CARD");
    await act(async () => HTMLElement.prototype.focus.call(card));
    tap(card);
    await screen.findByTestId("list-bar-asked");
    await screen.findByTestId("card-number");
    await waitFor(() => expect(document.activeElement).toBe(card));
  });

  it("does not take the focus back when a card charge is refused and the bar draws the CPF again", async () => {
    const client = stubClient([]);
    client.charge.mockResolvedValue({ ok: true, data: { status: "FAILED", declineReason: "CARD_DECLINED", retriable: true } } as never);
    const createOrder = vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => ({ ok: true, data: orderFor(input.method) }));
    renderList({ config: onPageStore(), client, createOrder, taxIdOnFile: true, buyer: { name: "Ana Teste", taxId: "52998224725" } });
    await screen.findByTestId("payment-list");
    tap(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    await revealCpf();
    await focusField("card-cvv");
    typeCard();
    const pay = screen.getByTestId("list-pay") as HTMLButtonElement;
    await waitFor(() => expect(pay.disabled).toBe(false));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(pay);
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(CHARGE_WINDOW_MS);
    });
    vi.useRealTimers();
    await waitFor(() => expect(client.charge).toHaveBeenCalledTimes(1));
    await screen.findByTestId("list-bar-cpf");
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    await waitFor(() => expect(document.activeElement).not.toBe(cpfInput()));
  });
});
