// @vitest-environment jsdom
/** The upgrade's payment step (FUT-9463): each stage's body, and its actions ranked (ADR 0049, 0147). */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { UpgradePaymentStage, UpgradePaymentWords } from "../types";
import { UpgradePaymentStep } from "../upgrade-payment-step";
import { upgradeWords } from "./upgrade-words";

afterEach(cleanup);

function renderStep(stage: UpgradePaymentStage, words: UpgradePaymentWords = upgradeWords) {
  const calls = { onAskAgain: vi.fn(), onClose: vi.fn() };
  const cardForm = (onSaved: () => void, onCancel: () => void) => (
    <>
      <button type="button" onClick={onSaved}>
        save card
      </button>
      <button type="button" onClick={onCancel}>
        cancel card
      </button>
    </>
  );
  render(<UpgradePaymentStep stage={stage} words={words} cardForm={cardForm} {...calls} />);
  return calls;
}

const text = (testId: string): string => screen.getByTestId(testId).textContent ?? "";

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

  it("brings the declined card's actions back, in order, when the card form is cancelled", () => {
    const { onAskAgain } = renderStep({ stage: "declined" });
    fireEvent.click(screen.getByTestId("billing-pay-change-card"));
    expect(screen.queryAllByTestId("billing-pay-retry")).toHaveLength(0);
    fireEvent.click(screen.getByText("cancel card"));
    expect(actionIds()).toEqual(["billing-pay-retry", "billing-pay-change-card", "billing-pay-dismiss"]);
    expect(screen.getByTestId("billing-pay-declined")).toBeTruthy();
    expect(onAskAgain).not.toHaveBeenCalled();
  });

  it("offers a new Pix once it expired, with dismiss under it", () => {
    const { onAskAgain } = renderStep({ stage: "expired" });
    expect(screen.getByTestId("billing-pay-expired").textContent).toContain("The $28.11 Pix expired.");
    expect(actionIds()).toEqual(["billing-pay-new-pix", "billing-pay-dismiss"]);
    fireEvent.click(screen.getByTestId("billing-pay-new-pix"));
    expect(onAskAgain).toHaveBeenCalledTimes(1);
  });

  it("words every action in the host's words", () => {
    renderStep({ stage: "declined" });
    expect(text("billing-pay-retry")).toBe("Try again");
    expect(text("billing-pay-change-card")).toBe("Change card");
    expect(text("billing-pay-dismiss")).toBe("Close");
    cleanup();
    renderStep({ stage: "expired" });
    expect(text("billing-pay-new-pix")).toBe("New Pix");
    cleanup();
    renderStep({ stage: "ok" });
    expect(text("billing-pay-done")).toBe("Done");
  });

  it("offers only close while the Pix or the card is still running", () => {
    const { onClose } = renderStep({ stage: "pix", qrText: "00020126pix" });
    expect(actionIds()).toEqual(["billing-pay-dismiss"]);
    expect(text("billing-pay-dismiss")).toBe("Close");
    fireEvent.click(screen.getByTestId("billing-pay-dismiss"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("tells the card's hint while it is charged", () => {
    renderStep({ stage: "card-running" });
    expect(text("billing-pay-card")).toContain("This takes a few seconds.");
  });

  it("names the header's close in the host's words and closes the step with it", () => {
    const { onClose } = renderStep({ stage: "card-running" }, { ...upgradeWords, actions: { ...upgradeWords.actions, close: "Leave the payment" } });
    expect(screen.getByTestId("billing-pay")).toBeTruthy();
    const close = screen.getByTestId("billing-pay-close");
    expect(close.getAttribute("aria-label")).toBe("Leave the payment");
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the step as narrow as a small dialog", () => {
    renderStep({ stage: "ok" });
    expect(getComputedStyle(screen.getByRole("dialog")).maxWidth).toBe("37.5rem");
  });
});

describe("the upgrade's payment step on a phone", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rises from the bottom edge as a sheet", () => {
    renderStep({ stage: "ok" });
    expect(getComputedStyle(screen.getByRole("dialog")).marginTop).toBe("auto");
  });
});
