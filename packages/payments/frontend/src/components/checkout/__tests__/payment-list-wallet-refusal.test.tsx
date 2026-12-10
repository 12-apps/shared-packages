// @vitest-environment jsdom
/**
 * FUT-6543 — every wallet refusal that never reaches the server is told to the
 * host through `CheckoutPaymentList.onWalletRefused`, with the amounts and the
 * order's facts, while the buyer reads exactly what they read before:
 *
 *  - `amount_mismatch`: the order asks another amount than the sheet showed;
 *  - `answer_rejected`: the sheet's answer rejected (not the buyer closing it);
 *  - `pay_threw`: the charge call threw instead of answering.
 *
 * A closed sheet, a paid charge and a provider's own decline report nothing,
 * and a host port that throws never costs the buyer the refusal copy.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";

import type { WalletRefusalReport } from "../list/types";
import type { CreateOrderRequest, CreateOrderResult } from "../types";
import { installApple, installGoogle, orderFor, renderList, stubClient, uninstallWallets, walletStore } from "./list-harness";

const validate = () => vi.fn(async () => ({ merchantSession: "ok" }));
const createOrder = (extra: Parameters<typeof orderFor>[1] = {}) =>
  vi.fn(async (input: CreateOrderRequest): Promise<CreateOrderResult> => ({ ok: true, data: orderFor(input.method, extra) }));
const appleButton = () => screen.findByRole("button", { name: "Pagar com Apple Pay" });
const appleFailed = /^Não foi possível concluir o pagamento com o Apple Pay/;
const googleFailed = /^Não foi possível concluir o pagamento com o Google Pay/;

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  uninstallWallets();
  cleanup();
});

describe("onWalletRefused — amount_mismatch", () => {
  it("reports the sheet's cents and the order's, fails the sheet, and charges nothing (Apple Pay)", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    // The sheet shows R$ 25,00; the order asks R$ 27,00.
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), list: { totalCents: 2500, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: { data: "secret-key" } } } }));
    await waitFor(() => expect(sessions[0]?.completed).toEqual([1]));
    await screen.findByText(appleFailed);
    expect(client.chargeWallet).not.toHaveBeenCalled();
    expect(onWalletRefused).toHaveBeenCalledTimes(1);
    expect(onWalletRefused).toHaveBeenCalledWith({
      reason: "amount_mismatch",
      wallet: "APPLE_PAY",
      sheetCents: 2500,
      orderId: "o-card",
      method: "CARD",
      status: "AWAITING_PAYMENT",
      totalCents: 2700,
      amountDueCents: null,
    });
    // Never the wallet's key.
    expect(JSON.stringify(onWalletRefused.mock.calls)).not.toContain("secret-key");
  });

  it("names the order's amount due when it answers one", async () => {
    const { sessions } = installApple();
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client: stubClient(), createOrder: createOrder({ amountDueCents: 2300 }), list: { totalCents: 2200, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(onWalletRefused).toHaveBeenCalledTimes(1));
    expect(onWalletRefused.mock.calls[0]?.[0]).toMatchObject({ reason: "amount_mismatch", sheetCents: 2200, totalCents: 2700, amountDueCents: 2300 });
  });
});

describe("onWalletRefused — answer_rejected", () => {
  it("reports the error's name and message when the sheet's answer rejects, and the buyer reads the same refusal (Google Pay)", async () => {
    // Rejected once the order is raised and the runner holds the sheet, as a real sheet answers later.
    const answer: { reject: (error: unknown) => void } = { reject: () => undefined };
    const pending = new Promise<unknown>((_resolve, fail) => Object.assign(answer, { reject: fail }));
    installGoogle(() => pending);
    const client = stubClient();
    const raise = createOrder();
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(), client, createOrder: raise, list: { totalCents: 2700, onWalletRefused } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    await waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    await act(async () => {
      await raise.mock.results[0]?.value;
    });
    await act(async () => answer.reject(new TypeError("OR_BIBED_06")));
    await screen.findByText(googleFailed);
    expect(client.chargeWallet).not.toHaveBeenCalled();
    expect(onWalletRefused).toHaveBeenCalledTimes(1);
    expect(onWalletRefused.mock.calls[0]?.[0]).toMatchObject({
      reason: "answer_rejected",
      wallet: "GOOGLE_PAY",
      sheetCents: 2700,
      orderId: "o-card",
      totalCents: 2700,
      errorName: "TypeError",
      errorMessage: "OR_BIBED_06",
    });
  });

  it("reports nothing when the buyer only closed the sheet", async () => {
    installGoogle(async () => Promise.reject(Object.assign(new Error("closed"), { statusCode: "CANCELED" })));
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(), client: stubClient(), createOrder: createOrder(), list: { totalCents: 2700, onWalletRefused } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    await waitFor(() => expect(screen.getByTestId("payment-list").getAttribute("data-locked")).toBe("false"));
    expect(onWalletRefused).not.toHaveBeenCalled();
  });
});

describe("onWalletRefused — pay_threw", () => {
  it("reports a charge call that threw, fails the sheet, and the buyer reads the same refusal (Apple Pay)", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    client.chargeWallet.mockRejectedValue(new Error("Failed to fetch"));
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), list: { totalCents: 2700, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(sessions[0]?.completed).toEqual([1]));
    await screen.findByText(appleFailed);
    expect(client.chargeWallet).toHaveBeenCalledTimes(1);
    expect(onWalletRefused).toHaveBeenCalledTimes(1);
    expect(onWalletRefused.mock.calls[0]?.[0]).toMatchObject({
      reason: "pay_threw",
      wallet: "APPLE_PAY",
      sheetCents: 2700,
      orderId: "o-card",
      errorName: "Error",
      errorMessage: "Failed to fetch",
    });
  });
});

describe("onWalletRefused — what an error carries (FUT-6543 review)", () => {
  it("never carries a key- or tax-id-shaped run that a client error echoed from the request", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    const key = "eyJkYXRhIjoiYXBwbGUtcGF5bWVudC1kYXRhLWtleS1zZWNyZXQifQ";
    client.chargeWallet.mockRejectedValue(new Error(`POST /charge failed: {"key":"${key}","taxId":"123.456.789-09"}`));
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), list: { totalCents: 2700, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(onWalletRefused).toHaveBeenCalledTimes(1));
    const message = onWalletRefused.mock.calls[0]?.[0].errorMessage ?? "";
    expect(message).toContain("POST /charge failed");
    expect(message).not.toContain(key);
    expect(message).not.toMatch(/123\.?456\.?789/);
  });

  it("reads a wallet SDK's plain object by its status fields, and never stringifies anything else", async () => {
    const answer: { reject: (error: unknown) => void } = { reject: () => undefined };
    const pending = new Promise<unknown>((_resolve, fail) => Object.assign(answer, { reject: fail }));
    installGoogle(() => pending);
    const raise = createOrder();
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(), client: stubClient(), createOrder: raise, list: { totalCents: 2700, onWalletRefused } });
    fireEvent.click(await screen.findByTestId("google-pay-native"));
    await waitFor(() => expect(raise).toHaveBeenCalledTimes(1));
    await act(async () => {
      await raise.mock.results[0]?.value;
    });
    await act(async () => answer.reject({ statusCode: "DEVELOPER_ERROR", statusMessage: "Unknown merchant" }));
    await waitFor(() => expect(onWalletRefused).toHaveBeenCalledTimes(1));
    expect(onWalletRefused.mock.calls[0]?.[0]).toMatchObject({ reason: "answer_rejected", errorName: "DEVELOPER_ERROR", errorMessage: "Unknown merchant" });
  });
});

describe("onWalletRefused — a sheet that can no longer be told (FUT-6543 review)", () => {
  it("reports nothing, and says no refusal, when the sheet throws on being told of an accepted charge", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    client.chargeWallet.mockResolvedValue({ ok: true, data: { status: "PAID" } });
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), list: { totalCents: 2700, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    const session = sessions[0];
    if (!session) throw new Error("no session");
    Object.assign(session, {
      completePayment: () => {
        throw new DOMException("The session is no longer active", "InvalidStateError");
      },
    });
    await act(async () => session.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(client.chargeWallet).toHaveBeenCalledTimes(1));
    await screen.findByTestId("payment-status");
    expect(onWalletRefused).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText(appleFailed)).toBeNull());
  });

  it("reports an amount mismatch ONCE, and still says the refusal, when the sheet throws on being failed", async () => {
    const { sessions } = installApple();
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client: stubClient(), createOrder: createOrder(), list: { totalCents: 2500, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    const session = sessions[0];
    if (!session) throw new Error("no session");
    Object.assign(session, {
      completePayment: () => {
        throw new DOMException("The session is no longer active", "InvalidStateError");
      },
    });
    await act(async () => session.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await screen.findByText(appleFailed);
    expect(onWalletRefused).toHaveBeenCalledTimes(1);
    expect(onWalletRefused.mock.calls[0]?.[0].reason).toBe("amount_mismatch");
  });
});

describe("onWalletRefused — what it never does", () => {
  it("reports nothing for a paid charge, nor for the provider's own decline (the server answered)", async () => {
    const { sessions } = installApple();
    const client = stubClient();
    client.chargeWallet.mockResolvedValueOnce({ ok: false, error: "Cartão recusado.", code: "DECLINED" });
    const onWalletRefused = vi.fn<(report: WalletRefusalReport) => void>();
    renderList({ config: walletStore(["APPLE_PAY"]), client, createOrder: createOrder(), list: { totalCents: 2700, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await screen.findByText("Cartão recusado.");
    expect(onWalletRefused).not.toHaveBeenCalled();
  });

  it("keeps the buyer's refusal when the host's port throws", async () => {
    const { sessions } = installApple();
    const onWalletRefused = vi.fn(() => {
      throw new Error("tracker down");
    });
    renderList({ config: walletStore(["APPLE_PAY"]), client: stubClient(), createOrder: createOrder(), list: { totalCents: 2500, onWalletRefused }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(sessions[0]?.completed).toEqual([1]));
    await screen.findByText(appleFailed);
    expect(onWalletRefused).toHaveBeenCalledTimes(1);
  });

  it("refuses exactly as before for a host that gives no port", async () => {
    const { sessions } = installApple();
    renderList({ config: walletStore(["APPLE_PAY"]), client: stubClient(), createOrder: createOrder(), list: { totalCents: 2500 }, validateApplePayMerchant: validate() });
    fireEvent.click(await appleButton());
    await act(async () => sessions[0]?.onpaymentauthorized?.({ payment: { token: { paymentData: {} } } }));
    await waitFor(() => expect(sessions[0]?.completed).toEqual([1]));
    await screen.findByText(appleFailed);
  });
});
