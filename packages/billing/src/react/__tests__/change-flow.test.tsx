// @vitest-environment jsdom
/** The change at the next charge: the dialog, its confirmation and its undo. */
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PlanBillingSlots } from "../types";
import { words } from "./fixtures";
import { deferred, ready, renderScreen, slots } from "./render";

afterEach(cleanup);

const open = (): void => {
  fireEvent.click(screen.getByTestId("billing-change-plan"));
};
const radios = (): HTMLElement[] => screen.getAllByRole("radio");
const checked = (): string[] => radios().map((radio) => radio.getAttribute("aria-checked") ?? "");
const choose = (index: number): void => {
  fireEvent.click(radios()[index] as HTMLElement);
};
const period = (name: "Yearly" | "Monthly"): HTMLElement => screen.getByRole("button", { name });
// A loading button is aria-disabled rather than natively disabled, so it keeps focus.
const disabled = (testId: string): boolean => screen.getByTestId(testId).getAttribute("aria-disabled") === "true";
const gone = async (testId: string): Promise<void> => {
  await waitFor(() => expect(screen.queryByTestId(testId)).toBeNull());
};

const scheduled = {
  target: { kind: "PLAN" as const, plan: "max", interval: "YEAR" as const },
  effectiveAt: new Date("2027-01-14T12:00:00Z"),
};

describe("the change dialog", () => {
  it("opens on the period NOT paid today, with the current plan chosen and the options in order", () => {
    renderScreen();
    open();
    expect(period("Yearly").getAttribute("aria-pressed")).toBe("true");
    expect(radios().map((radio) => radio.getAttribute("data-testid"))).toEqual([
      "billing-option-plan:max",
      "billing-option-free",
    ]);
    expect(checked()).toEqual(["true", "false"]);
    expect(screen.getByText("$96 a year")).toBeDefined();
    expect(screen.getByText("Move to max YEAR?")).toBeDefined();
  });

  it("marks the current plan on the period paid today and leaves only Back there", () => {
    renderScreen();
    open();
    fireEvent.click(period("Monthly"));
    expect(screen.getByText("$10 a month · current plan")).toBeDefined();
    expect(screen.getByText("That is already the plan.")).toBeDefined();
    expect(screen.queryAllByTestId("billing-confirm-change")).toHaveLength(0);
    expect(screen.getByTestId("billing-back")).toBeDefined();
  });

  it("draws no terms and no Confirm until an option is chosen, when the plan is not offered", async () => {
    renderScreen({ view: ready({ plan: { id: "legacy", name: "Legacy", interval: "MONTH" } }) });
    open();
    expect(checked()).toEqual(["false", "false"]);
    await waitFor(() => expect(screen.queryByText(words.dialog.alreadyCurrent)).toBeNull());
    expect(screen.queryAllByTestId("billing-confirm-change")).toHaveLength(0);
    choose(0);
    expect(screen.getByText("Move to max YEAR?")).toBeDefined();
    expect(screen.getByTestId("billing-confirm-change")).toBeDefined();
  });

  it("draws no Confirm for terms the host words with a null confirm, leaving only Back", () => {
    const dialog = { ...words.dialog, terms: () => ({ title: "Max YEAR is not sold.", body: ["Choose another."], confirm: null }) };
    renderScreen({ words: { ...words, dialog } });
    open();
    expect(screen.getByText("Max YEAR is not sold.")).toBeDefined();
    expect(screen.queryAllByTestId("billing-confirm-change")).toHaveLength(0);
    expect(screen.getByTestId("billing-back")).toBeDefined();
  });

  it("starts over on each opening", async () => {
    renderScreen();
    open();
    choose(1);
    fireEvent.click(screen.getByTestId("billing-back"));
    await gone("billing-change-dialog");
    open();
    expect(checked()).toEqual(["true", "false"]);
  });

  it("changes nothing when closed", async () => {
    const { props } = renderScreen();
    open();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await gone("billing-change-dialog");
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("marks the chosen option and closes once the host has it", async () => {
    const attempt = deferred();
    const onScheduleChange = vi.fn(() => attempt.promise);
    renderScreen({ onScheduleChange });
    open();
    choose(1);
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    expect(onScheduleChange).toHaveBeenCalledWith({ kind: "FREE" });
    expect(disabled("billing-confirm-change")).toBe(true);
    attempt.resolve();
    await gone("billing-change-dialog");
  });

  it("leaves everything as it was when the host rejects, with the button enabled again", async () => {
    const attempt = deferred();
    renderScreen({ onScheduleChange: () => attempt.promise });
    open();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    attempt.reject(new Error("refused"));
    await waitFor(() => expect(disabled("billing-confirm-change")).toBe(false));
    expect(screen.getByTestId("billing-change-dialog")).toBeDefined();
    expect(screen.queryAllByTestId("billing-pending")).toHaveLength(0);
  });
});

describe("a change waiting", () => {
  it("shows under the total and is undone, the button disabled meanwhile", async () => {
    const attempt = deferred();
    const onUndoChange = vi.fn(() => attempt.promise);
    const screenOf = renderScreen({ view: ready({ scheduled }), onUndoChange });
    expect(screen.getByTestId("billing-pending").textContent).toContain("Moves to max YEAR on 2027-01-14");
    fireEvent.click(screen.getByTestId("billing-undo"));
    expect(disabled("billing-undo")).toBe(true);
    attempt.resolve();
    await waitFor(() => expect(disabled("billing-undo")).toBe(false));
    expect(onUndoChange).toHaveBeenCalledTimes(1);
    // The host re-reads and hands the account back with nothing waiting.
    screenOf.update({ view: ready() });
    expect(screen.queryAllByTestId("billing-pending")).toHaveLength(0);
  });
});

describe("to the month from a year paid by Pix", () => {
  const yearByPix = ready({ plan: { id: "max", name: "Max", interval: "YEAR" }, payment: { method: "pix" } });

  it("asks for the card first and marks the change only once it is saved", async () => {
    const { props } = renderScreen({ view: yearByPix });
    open();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    expect(screen.getByTestId("billing-card-panel")).toBeDefined();
    // The dialog leaves: it would cover the card form.
    await gone("billing-change-dialog");
    expect(props.onScheduleChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("save card"));
    expect(props.onScheduleChange).toHaveBeenCalledWith({ kind: "PLAN", plan: "max", interval: "MONTH" });
  });

  const saveCard = async (): Promise<void> => {
    open();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    fireEvent.click(screen.getByText("save card"));
    await gone("billing-change-dialog");
    await gone("billing-card-panel");
  };

  it("keeps the change button busy while the host marks the change after the card", async () => {
    const attempt = deferred();
    renderScreen({ view: yearByPix, onScheduleChange: () => attempt.promise });
    await saveCard();
    expect(disabled("billing-change-plan")).toBe(true);
    attempt.resolve();
    await waitFor(() => expect(disabled("billing-change-plan")).toBe(false));
    await waitFor(() => expect(screen.queryByText(words.changeFailed)).toBeNull());
  });

  it("says the change was not marked when the host rejects after the card", async () => {
    const attempt = deferred();
    renderScreen({ view: yearByPix, onScheduleChange: () => attempt.promise });
    await saveCard();
    attempt.reject(new Error("refused"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(words.changeFailed));
    expect(disabled("billing-change-plan")).toBe(false);
    expect(screen.getByText(words.changeFailed)).toBeDefined();
    open();
    await waitFor(() => expect(screen.queryByText(words.changeFailed)).toBeNull());
  });

  it("marks nothing when the card form is closed", async () => {
    const { props } = renderScreen({ view: yearByPix });
    open();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    const close = screen.getAllByRole("button", { name: "Close" });
    fireEvent.click(close[close.length - 1] as HTMLElement);
    await gone("billing-card-panel");
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("closes the card panel when the host's form cancels, changing nothing", async () => {
    const cardForm: PlanBillingSlots["cardForm"] = ({ onCancel }) => (
      <button type="button" onClick={onCancel}>
        cancel card
      </button>
    );
    const { props } = renderScreen({ view: yearByPix, slots: { ...slots, cardForm } });
    open();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    fireEvent.click(screen.getByText("cancel card"));
    await gone("billing-card-panel");
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("needs no card to move to free", () => {
    const { props } = renderScreen({ view: yearByPix });
    open();
    choose(1);
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    expect(screen.queryAllByTestId("billing-card-panel")).toHaveLength(0);
    expect(props.onScheduleChange).toHaveBeenCalledWith({ kind: "FREE" });
  });
});

describe("to the month from a month paid by Pix", () => {
  const monthByPix = ready({ plan: { id: "legacy", name: "Legacy", interval: "MONTH" }, payment: { method: "pix" } });

  it("asks for the card first: the month takes nothing else, whatever the period paid today", () => {
    const { props } = renderScreen({ view: monthByPix });
    open();
    fireEvent.click(period("Monthly"));
    choose(0);
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    expect(screen.getByTestId("billing-card-panel")).toBeDefined();
    expect(props.onScheduleChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("save card"));
    expect(props.onScheduleChange).toHaveBeenCalledWith({ kind: "PLAN", plan: "max", interval: "MONTH" });
  });

  it("needs no card to move to the year", () => {
    const { props } = renderScreen({ view: monthByPix });
    open();
    choose(0);
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    expect(screen.queryAllByTestId("billing-card-panel")).toHaveLength(0);
    expect(props.onScheduleChange).toHaveBeenCalledWith({ kind: "PLAN", plan: "max", interval: "YEAR" });
  });
});

describe("from a refusal that asks for a card", () => {
  const target = { kind: "PLAN" as const, plan: "max", interval: "YEAR" as const };
  const refusedFor = (thenChange: boolean) => ({
    ...words,
    dialog: {
      ...words.dialog,
      terms: () => ({
        title: "Move to max YEAR?",
        body: [],
        confirm: "Confirm YEAR",
        confirmDisabled: true,
        alert: { text: "A card is needed first.", action: { label: "Add a card", cardStep: { thenChange } } },
      }),
    },
  });
  const askCard = async (): Promise<void> => {
    open();
    fireEvent.click(screen.getByTestId("billing-change-alert-action"));
    // The card panel takes the dialog's place, as for a confirm that needs a card.
    await gone("billing-change-dialog");
    expect(screen.getByTestId("billing-card-panel")).toBeDefined();
  };

  it("opens the card step from the refusal's action and marks the change once the card is saved", async () => {
    const { props } = renderScreen({ words: refusedFor(true) });
    await askCard();
    expect(props.onScheduleChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("save card"));
    await gone("billing-card-panel");
    expect(props.onScheduleChange).toHaveBeenCalledWith(target);
  });

  it("says the change was not marked when the host rejects after the card the refusal asked for", async () => {
    const attempt = deferred();
    renderScreen({ words: refusedFor(true), onScheduleChange: () => attempt.promise });
    await askCard();
    fireEvent.click(screen.getByText("save card"));
    await gone("billing-card-panel");
    attempt.reject(new Error("refused"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(words.changeFailed));
  });

  it("only keeps the card, marking nothing, when the refusal's card step does not go on to the change", async () => {
    const { props } = renderScreen({ words: refusedFor(false) });
    await askCard();
    fireEvent.click(screen.getByText("save card"));
    await gone("billing-card-panel");
    expect(props.onScheduleChange).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText(words.changeFailed)).toBeNull());
  });
});
