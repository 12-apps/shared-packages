// @vitest-environment jsdom
/** The upgrade's payment step (FUT-9463): each stage's body, and its actions ranked (ADR 0049, 0147). */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { UpgradePaymentStage } from "../types";
import { UpgradePaymentStep } from "../upgrade-payment-step";
import { upgradeWords } from "./upgrade-words";

afterEach(cleanup);

function renderStep(stage: UpgradePaymentStage) {
  const calls = { onAskAgain: vi.fn(), onClose: vi.fn() };
  const cardForm = (onSaved: () => void) => (
    <button type="button" onClick={onSaved}>
      save card
    </button>
  );
  render(<UpgradePaymentStep stage={stage} words={upgradeWords} cardForm={cardForm} {...calls} />);
  return calls;
}

/** The step's own buttons in the order they are drawn, the header's close left out. */
const actionIds = (): string[] =>
  Array.from(screen.getByRole("dialog").querySelectorAll("button[data-testid^='billing-pay-']"))
    .map((button) => button.getAttribute("data-testid")!)
    .filter((id) => id !== "billing-pay-close");

describe("the upgrade's payment step", () => {
  it("draws the Pix to pay: the QR, the amount, until when and the code to copy", () => {
    renderStep({ stage: "pix", qrText: "00020126pix" });
    expect(screen.getByTestId("billing-pay-qr")).toBeTruthy();
    expect(screen.getByTestId("billing-pay-pix").textContent).toContain("$28.11");
    expect(screen.getByTestId("billing-pay-pix").textContent).toContain("Pay by today at 15:42");
    expect(screen.getByTestId("billing-pay-code").textContent).toContain("00020126pix");
    expect(screen.getByText("Pay with Pix")).toBeTruthy();
  });

  it("says the Pix is being opened, and the card is being charged", () => {
    renderStep({ stage: "pix-opening" });
    expect(screen.getByTestId("billing-pay-opening").textContent).toContain("Opening the Pix");
    cleanup();
    renderStep({ stage: "card-running" });
    expect(screen.getByTestId("billing-pay-card").textContent).toContain("card ending 4242");
  });

  it("shows the paid upgrade with its next charge, and closes on Done", () => {
    const { onClose } = renderStep({ stage: "ok" });
    expect(screen.getByTestId("billing-pay-ok").textContent).toContain("The network is on Max.");
    expect(screen.getByTestId("billing-pay-next").textContent).toContain("$747.00 on 2027-02-01");
    fireEvent.click(screen.getByTestId("billing-pay-done"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ranks a declined card's actions: try again, change card, then dismiss under them", () => {
    const { onAskAgain, onClose } = renderStep({ stage: "declined" });
    expect(screen.getByTestId("billing-pay-declined").textContent).toContain("declined $28.11");
    expect(actionIds()).toEqual(["billing-pay-retry", "billing-pay-change-card", "billing-pay-dismiss"]);
    fireEvent.click(screen.getByTestId("billing-pay-retry"));
    expect(onAskAgain).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("billing-pay-dismiss"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("asks again once a new card is saved, and puts the actions away while the form is open", () => {
    const { onAskAgain } = renderStep({ stage: "declined" });
    fireEvent.click(screen.getByTestId("billing-pay-change-card"));
    expect(screen.queryAllByTestId("billing-pay-retry")).toHaveLength(0);
    fireEvent.click(screen.getByText("save card"));
    expect(onAskAgain).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("billing-pay-retry")).toBeTruthy();
  });

  it("offers a new Pix once it expired, with dismiss under it", () => {
    const { onAskAgain } = renderStep({ stage: "expired" });
    expect(screen.getByTestId("billing-pay-expired").textContent).toContain("The $28.11 Pix expired.");
    expect(actionIds()).toEqual(["billing-pay-new-pix", "billing-pay-dismiss"]);
    fireEvent.click(screen.getByTestId("billing-pay-new-pix"));
    expect(onAskAgain).toHaveBeenCalledTimes(1);
  });
});
