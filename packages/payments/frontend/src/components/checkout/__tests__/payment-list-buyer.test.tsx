// @vitest-environment jsdom
/**
 * FUT-3685 — the CPF asked ONCE. FUT-7528 moved it into the bottom bar, above
 * the button, for the way to pay chosen.
 *
 *  - It shows when the CHOSEN online method needs it under the chain rule and
 *    the buyer arrived without one (E1). Its hint names the provider that asks.
 *    While a wallet is offered it stays at the top, above the wallets (P2,
 *    FUT-7559, moves that one too).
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
import type { CheckoutCustomerField } from "../types";
import { handOffStore, installGoogle, onPageStore, renderList, stubClient, uninstallWallets, walletStore } from "./list-harness";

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

  it("stays at the top while a wallet is offered: a store whose only CPF-needing way to pay is the card behind Google Pay", async () => {
    installGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"], { customerSchema: CPF_FOR_CARD, methods: ["PIX", "CARD"] }), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    await screen.findByTestId("list-wallets");
    expect(screen.getByTestId("list-buyer-taxId")).toBeTruthy();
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

  it("moves the focus to the card number when the CPF is complete and a new card is chosen", async () => {
    renderList({ config: onPageStore(), client: stubClient([]), taxIdOnFile: false });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-CARD"));
    await screen.findByTestId("list-bar-cpf");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("card-number")));
    expect(reason()).toBe("Preencha os dados do cartão.");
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

  it("goes back to the top beside the wallets it holds once the bar stops drawing it: wallet ready late, then a door row (FUT-7528 round 3)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700, door: [door()] } });
    await screen.findByTestId("payment-list");
    fireEvent.click(radio("list-option-PIX"));
    await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    type("list-buyer-taxId", "529.982");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    // Held while the bar draws the field.
    await waitFor(() => expect(screen.getByTestId("list-wallets-held").textContent).toBe("Digite seu CPF ou CNPJ para pagar pelo app."));
    expect(within(screen.getByTestId("list-bar-cpf")).getByTestId("list-buyer-taxId")).toBeTruthy();
    fireEvent.click(radio("list-door-cash"));
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
    // The bar no longer draws it: the top does, with what was typed, and the wallet stays held beside it.
    const field = (await within(screen.getByTestId("list-top")).findByTestId("list-buyer-taxId")) as HTMLInputElement;
    expect(field.value).toBe("529.982");
    expect(screen.getAllByTestId("list-buyer-taxId")).toHaveLength(1);
    expect(screen.getByTestId("list-wallets-held").textContent).toBe("Digite seu CPF ou CNPJ para pagar pelo app.");
    // Pix again with a wallet ready: the CPF stays at the top, beside the wallet (no move back under the finger).
    fireEvent.click(radio("list-option-PIX"));
    await waitFor(() => expect(payButton().textContent).not.toContain("Enviar pedido"));
    expect(within(screen.getByTestId("list-top")).getByTestId("list-buyer-taxId")).toBe(field);
    await waitFor(() => expect(screen.queryByTestId("list-bar-cpf")).toBeNull());
    expect(field.value).toBe("529.982");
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
    expect(screen.getByTestId("list-wallets-held").textContent).toBe("Digite seu CPF ou CNPJ para pagar pelo app.");
  });

  it("stays in the bar when a CPF row was preselected before a wallet turned ready, the wallet held beside a field on screen (FUT-7528 round 3)", async () => {
    const wallet = lateGoogle();
    renderList({ config: walletStore(["GOOGLE_PAY"]), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700, lastMethod: "PIX" } });
    await screen.findByTestId("payment-list");
    await waitFor(() => expect(radio("list-option-PIX").checked).toBe(true));
    const field = await within(await screen.findByTestId("list-bar-cpf")).findByTestId("list-buyer-taxId");
    await act(async () => wallet.open({ result: true }));
    await screen.findByTestId("list-wallets");
    await waitFor(() => expect(screen.getByTestId("list-wallets-held").textContent).toBe("Digite seu CPF ou CNPJ para pagar pelo app."));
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

  it("holds the wallet buttons with the bar's reason until the CPF is good (E3)", async () => {
    installGoogle();
    renderList({ config: walletStore(), client: stubClient([]), taxIdOnFile: false, list: { totalCents: 2700 } });
    const native = await screen.findByTestId("google-pay-native");
    await waitFor(() => expect(native.getAttribute("aria-disabled")).toBe("true"));
    expect(screen.getByTestId("list-wallets-held").textContent).toBe("Digite seu CPF ou CNPJ para pagar pelo app.");
    type("list-buyer-taxId", "529.982.247-25");
    await waitFor(() => expect(screen.getByTestId("google-pay-native").getAttribute("aria-disabled")).toBeNull());
    await waitFor(() => expect(screen.queryByTestId("list-wallets-held")).toBeNull());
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
