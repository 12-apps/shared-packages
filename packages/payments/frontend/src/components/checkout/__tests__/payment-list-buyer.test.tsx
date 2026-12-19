// @vitest-environment jsdom
/**
 * FUT-3685 — the CPF asked ONCE. FUT-7528 moved it into the bottom bar, above
 * the button, for the way to pay chosen.
 *
 *  - It shows when the CHOSEN online method needs it under the chain rule and
 *    the buyer arrived without one (E1). Its hint names the provider that asks.
 *    A wallet never asks it at the top: tapped without the CPF its provider
 *    needs, it opens the field in the bar, focused, and no sheet (FUT-7559).
 *  - It holds the online rows' button and the wallet buttons with the bar's
 *    reason (E3); a door row is never held by it (R3).
 *  - With a CPF on file there is no field but a payer line whose "Alterar"
 *    reveals it in the bar — never a Dados step (E2, K6, R9).
 *  - The hand-off provider's mobile stays inside its own row (K4); a card
 *    typed now holds "Pagar" until its fields are good.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

import type { CheckoutDoorOption } from "../list/types";
import type { CheckoutCustomerField, CreateOrderRequest, CreateOrderResult } from "../types";
import { SAVED_VISA, handOffStore, installApple, installGoogle, listFlow, onPageStore, orderFor, renderList, stubClient, uninstallWallets, walletStore } from "./list-harness";

// A raised order is parked in `sessionStorage` (FUT-1140); one test's must not resume in the next.
beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  uninstallWallets();
  cleanup();
});

const radio = (testId: string): HTMLInputElement => screen.getByTestId(`${testId}-radio`) as HTMLInputElement;
const payButton = (): HTMLButtonElement => screen.getByTestId("list-pay") as HTMLButtonElement;
const reason = (): string | null => screen.queryByTestId("list-blocked-reason")?.textContent ?? null;
const type = (testId: string, value: string): void => {
  fireEvent.change(screen.getByTestId(testId), { target: { value } });
};

/** Google Pay installed, its `isReadyToPay` answered only when the test opens the latch. */
function lateGoogle(): { open: (answer: { result: boolean }) => void } {
  const google = installGoogle();
  const answers: ((answer: { result: boolean }) => void)[] = [];
  const late = new Promise<{ result: boolean }>((resolve) => answers.push(resolve));
  google.isReadyToPay.mockImplementation(() => late);
  return { open: (answer) => answers.forEach((resolve) => resolve(answer)) };
}

function door(): CheckoutDoorOption {
  return { id: "cash", label: "Dinheiro", hint: "Diga se precisa de troco", action: "Enviar pedido", blocked: null, onSend: vi.fn() };
}

/** Only the CARD needs a CPF at this store; Pix does not. */
const CPF_FOR_CARD: CheckoutCustomerField[] = [{ key: "taxId", type: "CPF", required: true, methods: ["CARD"] }];

describe("the CPF in the bar, for the way to pay chosen (E1, FUT-7528)", () => {
  it("is not asked before anything is chosen, and lands in the bar above the button once Pix is, with the provider's reason", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
    fireEvent.click(radio("list-option-PIX"));
    const bar = await screen.findByTestId("list-bar-cpf");
    expect(within(bar).getByText("CPF ou CNPJ")).toBeTruthy();
    expect(within(bar).getByText("o PagBank pede para pagar pelo app")).toBeTruthy();
    expect(within(bar).getByLabelText(/^CPF ou CNPJo PagBank pede para pagar pelo app/)).toBeTruthy();
    expect(within(bar).getByPlaceholderText("CPF ou CNPJ")).toBeTruthy();
    const keep = within(bar).getByLabelText("Salvar meus dados para a próxima compra") as HTMLInputElement;
    expect(keep.checked).toBe(true);
    expect(bar.compareDocumentPosition(payButton()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Never inside a row, and never at the top with no wallet offered.
    await waitFor(() => expect(within(screen.getByTestId("list-option-PIX")).queryByTestId("list-buyer-taxId")).toBeNull());
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
  });

  it("follows the chosen row, not the union over the list (FUT-7528)", async () => {
    // Pix asks nothing; the card does — so the field shows only with the card chosen.
    renderList({ config: onPageStore({ customerSchema: CPF_FOR_CARD }), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
    fireEvent.click(radio("list-option-CARD"));
    await screen.findByTestId("list-bar-cpf");
    await waitFor(() => expect(reason()).toBe("Digite seu CPF ou CNPJ para pagar pelo app."));
  });

  it("is never at the top while a wallet is offered: a store whose only CPF-needing way to pay is the card behind Google Pay (FUT-7559)", async () => {
    installGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"], { customerSchema: CPF_FOR_CARD, methods: ["PIX", "CARD"] }), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    await screen.findByTestId("list-wallets");
    await waitFor(() => expect(within(screen.getByTestId("list-top")).queryByTestId("list-buyer-taxId")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
  });

  it("is not asked at a store whose chain needs no CPF", async () => {
    renderList({ config: onPageStore({ customerSchema: [] }), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
  });

  it("is not asked of a buyer who arrived with a valid one", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, buyer: { name: "Ana", taxId: "529.982.247-25" } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
  });

  it("says the CPF has 11 digits once the buyer leaves it short, and holds an online row's button for it (E3)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await screen.findByTestId("list-bar-cpf");
    type("list-buyer-taxId", "123");
    // Not while it is typed (FUT-4106): the bar's reason says why the button waits.
    fireEvent.blur(screen.getByTestId("list-buyer-taxId"));
    await screen.findByText("O CPF tem 11 dígitos, e o CNPJ, 14.");
    expect(payButton().disabled).toBe(true);
    expect(reason()).toBe("Digite seu CPF ou CNPJ para pagar pelo app.");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });

  it("keeps the focus in a complete CPF when a new card is chosen — the card is typed first (FUT-7560)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-CARD"));
    await screen.findByTestId("list-bar-cpf");
    const field = screen.getByTestId("list-buyer-taxId") as HTMLInputElement;
    await act(async () => HTMLElement.prototype.focus.call(field));
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(reason()).toBe("Preencha os dados do cartão."));
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  it("does not move when a declared wallet turns ready after a way to pay was chosen: the field, its value and the focus stay (FUT-7528 round 1)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    const field = (await screen.findByTestId("list-buyer-taxId")) as HTMLInputElement;
    await act(async () => HTMLElement.prototype.focus.call(field));
    type("list-buyer-taxId", "529.982");
    await waitFor(() => expect(field.value).toBe("529.982"));
    await waitFor(() => expect(document.activeElement).toBe(field));
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    expect(screen.getByTestId("list-buyer-taxId")).toBe(field);
    // Drawn in the bar, it stays in the bar: the top holds only the wallet.
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBe(field);
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(field.value).toBe("529.982");
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
  });

  it("asks it in the bar, focused, on a store that declares a wallet this device never offers (FUT-7528 round 2)", async () => {
    const google = installGoogle();
    google.isReadyToPay.mockResolvedValue({ result: false });
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(google.isReadyToPay).toHaveBeenCalled());
    // Nothing chosen and no wallet offered: no top, no field.
    await waitFor(() => expect(screen.queryByTestId("list-top")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
    fireEvent.click(radio("list-option-PIX"));
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("list-top")).toBeNull());
  });

  it("leaves the bar for a door row and comes back with its value, never at the top: wallet ready late (FUT-7559)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700, door: [door()] } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    // A wallet is never held for the CPF: its tap is what asks for it.
    await waitFor(() => expect(screen.queryByTestId("list-wallets-held")).toBeNull());
    fireEvent.click(radio("list-door-cash"));
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
    fireEvent.click(radio("list-option-PIX"));
    const field = (await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId")) as HTMLInputElement;
    expect(field.value).toBe("529.982");
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
  });

  it("stays in the bar, with its value, through another way to pay and back to Pix once a wallet turned ready (FUT-7528 round 3)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    const field = (await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId")) as HTMLInputElement;
    type("list-buyer-taxId", "529.982");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    fireEvent.click(radio("list-option-CARD"));
    await screen.findByTestId("card-number");
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBe(field);
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(screen.queryByTestId("card-number")).toBeNull());
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBe(field);
    expect(field.value).toBe("529.982");
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("list-wallets-held")).toBeNull());
  });

  it("stays in the bar when a CPF row was preselected before a wallet turned ready, the wallet left live (FUT-7528 round 3, FUT-7559)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700, lastMethod: "PIX" } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(radio("list-option-PIX").checked).toBe(true));
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    await waitFor(() => expect(screen.queryByTestId("list-wallets-held")).toBeNull());
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBe(field);
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    await waitFor(() => expect(within(screen.getByTestId("list-top")).queryByTestId("list-buyer-taxId")).toBeNull());
  });

  it("is never asked for a door row (R3)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, list: { door: [door()] } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await screen.findByTestId("list-bar-cpf");
    type("list-buyer-taxId", "123");
    fireEvent.click(radio("list-door-cash"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    expect(payButton().textContent).toContain("Enviar pedido");
    // A half-typed CPF does not hold the door, and the field leaves the bar.
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
  });

  it("opens the CPF in the bar, focused, for a wallet tapped without it, and no sheet; the bar's button pays with the wallet once it is good, never by itself (FUT-7559)", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    const native = await screen.findByTestId("google-pay-native");
    expect(native.getAttribute("aria-disabled")).toBeNull();
    await waitFor(() => expect(screen.queryByTestId("list-buyer-taxId")).toBeNull());
    fireEvent.click(native);
    expect(loadPaymentData).not.toHaveBeenCalled();
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getByTestId("list-wallets-waiting").textContent).toBe("O Google Pay espera o seu CPF ou CNPJ, logo abaixo.");
    expect(payButton().textContent).toContain("Pagar com Google Pay");
    expect(payButton().disabled).toBe(true);
    expect(reason()).toBe("Digite seu CPF ou CNPJ para pagar com Google Pay.");
    // A second tap while it is still missing opens nothing either.
    fireEvent.click(screen.getByTestId("google-pay-native"));
    expect(loadPaymentData).not.toHaveBeenCalled();
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("list-wallets-waiting")).toBeNull());
    // No auto-resume: a wallet's sheet needs a fresh gesture.
    expect(loadPaymentData).not.toHaveBeenCalled();
    fireEvent.click(payButton());
    expect(loadPaymentData).toHaveBeenCalledTimes(1);
  });

  it("opens the sheet when the wallet itself is tapped again once the CPF is good (FUT-7559)", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(screen.queryByTestId("list-wallets-waiting")).toBeNull());
    expect(loadPaymentData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("google-pay-native"));
    expect(loadPaymentData).toHaveBeenCalledTimes(1);
  });

  it("holds the bar's wallet button while the host re-prices, and lets it pay once the price is back (FUT-7559)", async () => {
    const { loadPaymentData } = installGoogle();
    const host = { config: walletStore(), client: stubClient([]), taxIdOnFile: false };
    const { rerender } = renderList({ ...host, list: { totalCents: 2700 } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    rerender(listFlow({ ...host, list: {} }));
    await waitFor(() => expect(reason()).toBe("Atualizando o valor…"));
    expect(payButton().textContent).toContain("Pagar com Google Pay");
    expect(payButton().disabled).toBe(true);
    rerender(listFlow({ ...host, list: { totalCents: 2500 } }));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    fireEvent.click(payButton());
    expect(loadPaymentData).toHaveBeenCalledTimes(1);
  });

  it("asks nothing of a wallet whose chain needs no CPF: the sheet opens at once (FUT-7559)", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"], { customerSchema: [] }), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    expect(loadPaymentData).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
  });

  it("opens the field over a door row without taking the door's button (FUT-7559)", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700, door: [door()] } });
    await screen.findByTestId("google-pay-native");
    fireEvent.click(radio("list-door-cash"));
    fireEvent.click(screen.getByTestId("google-pay-native"));
    expect(loadPaymentData).not.toHaveBeenCalled();
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(payButton().textContent).toContain("Enviar pedido");
    expect(radio("list-door-cash").checked).toBe(true);
  });
});

describe("a CPF on file (E2)", () => {
  it("shows no field, but the payer line — and 'Alterar' reveals the CPF in the bar, focused, never a Dados step", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
    expect(screen.getByTestId("list-payer").textContent).toContain("Pagando como Ana Teste · CPF ✓");
    fireEvent.click(screen.getByTestId("list-payer-change"));
    const field = await screen.findByTestId("list-buyer-taxId");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBe(field);
    await waitFor(() => expect(screen.queryByTestId("list-payer")).toBeNull());
    // Still Pagamento: no Dados form, no "Continuar".
    expect(screen.getByTestId("payment-list")).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId("checkout-continue")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("buyer-cpf")).toBeNull());
  });

  it("'Alterar' opens the CPF in the bar on a store that declares a wallet this device never offers (FUT-7528 round 2)", async () => {
    const google = installGoogle();
    google.isReadyToPay.mockResolvedValue({ result: false });
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(google.isReadyToPay).toHaveBeenCalled());
    fireEvent.click(radio("list-option-PIX"));
    fireEvent.click(await screen.findByTestId("list-payer-change"));
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    await waitFor(() => expect(screen.queryByTestId("list-top")).toBeNull());
  });

  it("opens holding the CPF the host passed, masked; a new one must be valid (K6, U3)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste", taxId: "52998224725" } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    fireEvent.click(screen.getByTestId("list-payer-change"));
    const field = (await screen.findByTestId("list-buyer-taxId")) as HTMLInputElement;
    const input = field.tagName === "INPUT" ? field : (field.querySelector("input") as HTMLInputElement);
    expect(input.value).toBe("529.982.247-25");
    expect(payButton().disabled).toBe(false);
    type("list-buyer-taxId", "111.111.111-1");
    await waitFor(() => expect(payButton().disabled).toBe(true));
    expect(reason()).toBe("Digite seu CPF ou CNPJ para pagar pelo app.");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });

  it("left empty keeps the saved CPF: pay stays live — the host passed none (review round 2)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    fireEvent.click(screen.getByTestId("list-payer-change"));
    await screen.findByTestId("list-buyer-taxId");
    expect(payButton().disabled).toBe(false);
    type("list-buyer-taxId", "529.982.247-25");
    type("list-buyer-taxId", "");
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });

  it("'Manter o documento salvo' closes the field, drops what was typed and brings the payer line back", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    fireEvent.click(screen.getByTestId("list-payer-change"));
    await screen.findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "123");
    await waitFor(() => expect(payButton().disabled).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: "Manter o documento salvo" }));
    await screen.findByTestId("list-payer");
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
    await waitFor(() => expect(payButton().disabled).toBe(false));
  });

  it("shows the payer line with nothing chosen, and hides it for a door row (C3)", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" }, list: { door: [door()] } });
    await screen.findByTestId("list-payer");
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-door-cash"));
    await waitFor(() => expect(screen.queryByTestId("list-payer")).toBeNull());
  });
});

describe("a wallet waiting for the CPF (FUT-7559)", () => {
  const createOrder = () => vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => ({ ok: true, data: orderFor(input.method) }));

  it("opens the sheet at once for a buyer with a CPF on file", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: true, list: { totalCents: 2700 } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    expect(loadPaymentData).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
  });

  it("waits, with no sheet, for a CPF on file the buyer is changing to one not yet valid", async () => {
    const { loadPaymentData } = installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" }, list: { totalCents: 2700 } });
    await screen.findByTestId("google-pay-native");
    fireEvent.click(screen.getByTestId("list-payer-change"));
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982");
    await act(async () => HTMLElement.prototype.blur.call(field));
    fireEvent.click(screen.getByTestId("google-pay-native"));
    expect(loadPaymentData).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(screen.getByTestId("list-wallets-waiting").textContent).toBe("O Google Pay espera o seu CPF ou CNPJ, logo abaixo.");
  });

  it("keeps the CPF in the bar, with its value, when the provider refuses the wallet's charge", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    client.chargeWallet.mockResolvedValue({ ok: false, error: "Cartão recusado.", code: "DECLINED" });
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), taxIdOnFile: false, list: { totalCents: 2700 }, validateApplePayMerchant: vi.fn(async () => ({ merchantSession: "ok" })) });
    fireEvent.click(await screen.findByRole("button", { name: "Pagar com Apple Pay" }));
    expect(sessions).toHaveLength(0);
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    expect(reason()).toBe("Digite seu CPF ou CNPJ para pagar com Apple Pay.");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    expect(sessions).toHaveLength(0);
    fireEvent.click(payButton());
    expect(sessions).toHaveLength(1);
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await screen.findByText("Cartão recusado.");
    // Hidden while the charge ran, it is back in the bar with what was typed.
    const back = (await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId")) as HTMLInputElement;
    expect(back.value).toBe("529.982.247-25");
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
  });

  it("brings the field back into the bar after Cancelar: card, wallet ready late, Pagar, Cancelar (R4-1, UI4-1)", async () => {
    const wallet = lateGoogle();
    const raise = createOrder();
    renderList({ config: walletStore(), client: stubClient([SAVED_VISA]), createOrder: raise, taxIdOnFile: false, list: { totalCents: 2700 } });
    await waitFor(() => expect(radio("list-option-CARD").checked).toBe(true));
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982.247-25");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    fireEvent.click(payButton());
    fireEvent.click(await screen.findByTestId("list-charge-cancel"));
    await waitFor(() => expect(screen.queryByTestId("list-charge-bar")).toBeNull());
    const field = (await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId")) as HTMLInputElement;
    expect(field.value).toBe("529.982.247-25");
    await waitFor(() => expect(within(screen.getByTestId("list-top")).queryByTestId("list-buyer-taxId")).toBeNull());
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    expect(raise).not.toHaveBeenCalled();
  });
});

describe("remembering the CPF", () => {
  it("saves a CPF typed in the bar, with the consent — and nothing for a CPF on file left alone", async () => {
    const save = vi.fn();
    const first = renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false, saveBuyerContact: save });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await screen.findByTestId("list-bar-cpf");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    fireEvent.click(payButton());
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ taxId: "52998224725" })));
    first.unmount();
    // The raised Pix is parked for a resume; the next checkout must not pick it up.
    window.sessionStorage.clear();

    const again = vi.fn();
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: true, buyer: { name: "Ana Teste" }, saveBuyerContact: again });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(payButton().disabled).toBe(false));
    fireEvent.click(payButton());
    await screen.findByTestId("list-pix");
    // A CPF on file nobody touched: nothing new to remember.
    expect(again).not.toHaveBeenCalled();
  });
});

describe("what stays inside a row", () => {
  it("asks the hand-off store's mobile inside its row, in its own words (K4)", async () => {
    renderList({ config: handOffStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(screen.queryByTestId("list-cpf")).toBeNull());
    fireEvent.click(radio("list-option-HAND_OFF"));
    const row = screen.getByTestId("list-option-HAND_OFF");
    expect(within(row).getByLabelText(/^Celular \(a InfinitePay pede para pagar pelo app\)/)).toBeTruthy();
    expect(reason()).toBe("Digite seu celular para pagar pelo app.");
    type("list-buyer-phone", "1198765");
    await screen.findByText("O celular precisa de DDD e 9 dígitos.");
    type("list-buyer-phone", "(11) 98765-4321");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    expect(payButton().textContent).toBe("Ir para a InfinitePayR$ 27,00");
  });

  it("offers \"Salvar meus dados\" once, in the row, when the row asks a field and the CPF block is not shown (FUT-7528 round 1)", async () => {
    renderList({ config: handOffStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-HAND_OFF"));
    const row = screen.getByTestId("list-option-HAND_OFF");
    await within(row).findByTestId("list-buyer-phone");
    expect(screen.getAllByTestId("list-save-profile")).toHaveLength(1);
    expect(within(row).getByTestId("list-save-profile")).toBeTruthy();
  });

  it("offers \"Salvar meus dados\" once, in the bar's CPF block, when the row asks a field too (FUT-7528 round 1)", async () => {
    const config = handOffStore();
    const head = config.chain?.[0];
    if (!head) throw new Error("the store has a chain head");
    config.chain = [{ ...head, customerSchema: [{ key: "phone", type: "MOBILE", required: true }, { key: "taxId", type: "CPF", required: true }] }];
    renderList({ config, client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-HAND_OFF"));
    const bar = await screen.findByTestId("list-bar-cpf");
    await within(screen.getByTestId("list-option-HAND_OFF")).findByTestId("list-buyer-phone");
    expect(screen.getAllByTestId("list-save-profile")).toHaveLength(1);
    expect(within(bar).getByTestId("list-save-profile")).toBeTruthy();
  });

  it("holds Pagar for a card typed now until number, name, MM/AA and CVV are all good, and says so", async () => {
    renderList({ config: onPageStore(), client: stubClient([]) });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-CARD"));
    expect(payButton().disabled).toBe(true);
    expect(reason()).toBe("Preencha os dados do cartão.");
    type("card-number", "4111 1111 1111 1111");
    type("card-holder", "ANA TESTE");
    type("card-expiry", "12/40");
    await waitFor(() => expect(payButton().disabled).toBe(true));
    type("card-cvv", "123");
    await waitFor(() => expect(payButton().disabled).toBe(false));
    await waitFor(() => expect(screen.queryByTestId("list-blocked-reason")).toBeNull());
  });
});
