// @vitest-environment jsdom
/** The change's terms beyond its sentences: facts, a note, a warning, figures still read, a button held. */
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ChangeTerms } from "../types";
import { words } from "./fixtures";
import { renderScreen } from "./render";

afterEach(cleanup);

const BASE: ChangeTerms = { title: "Move to max now?", body: [], confirm: "Move now" };

function openWith(terms: Partial<ChangeTerms>) {
  const dialog = { ...words.dialog, terms: () => ({ ...BASE, ...terms }) };
  const view = renderScreen({ words: { ...words, dialog } });
  fireEvent.click(screen.getByTestId("billing-change-plan"));
  return view;
}

const confirmButton = (): HTMLElement => screen.getByTestId("billing-confirm-change");
const held = (): boolean => {
  const button = confirmButton();
  return button.getAttribute("aria-disabled") === "true" || button.hasAttribute("disabled");
};

describe("the change's terms", () => {
  it("draws each fact as a label and its figure, with the line under the figure", () => {
    openWith({
      facts: [
        { label: "Now", value: "$28.11", detail: "3 stores × $9.37 · 18 days" },
        { label: "Payment", value: "Card ending 4242" },
      ],
    });
    const facts = screen.getByTestId("billing-change-facts");
    expect(within(facts).getByText("Now")).toBeDefined();
    expect(within(facts).getByText("$28.11")).toBeDefined();
    expect(within(facts).getByText("3 stores × $9.37 · 18 days")).toBeDefined();
    expect(within(facts).getByText("Payment")).toBeDefined();
    expect(within(facts).getByText("Card ending 4242")).toBeDefined();
  });

  it("draws the note under the facts", () => {
    openWith({ facts: [{ label: "Now", value: "$28.11" }], note: "No undo, no refund." });
    expect(screen.getByTestId("billing-change-note").textContent).toBe("No undo, no refund.");
  });

  it("draws the warning with its action, which the host answers, and leaves the button as the host says", () => {
    const onAction = vi.fn();
    openWith({ alert: { text: "Pay the open charge first.", action: { label: "Pay it", onAction } }, confirmDisabled: true });
    const alert = screen.getByTestId("billing-change-alert");
    expect(alert.className).toContain("MuiAlert-colorWarning");
    expect(within(alert).getByText("Pay the open charge first.")).toBeDefined();
    fireEvent.click(screen.getByTestId("billing-change-alert-action"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(held()).toBe(true);
  });

  it("closes the dialog before an action that leaves it", () => {
    const onAction = vi.fn();
    openWith({ alert: { text: "An upgrade waits for its payment.", action: { label: "See the charge", onAction, leaves: true } }, confirmDisabled: true });
    fireEvent.click(screen.getByTestId("billing-change-alert-action"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByTestId("billing-change-dialog")).toHaveLength(0);
  });

  it("keeps the dialog open for an action that stays in it", () => {
    const onAction = vi.fn();
    openWith({ alert: { text: "The price has not opened yet.", action: { label: "Try again", onAction } } });
    fireEvent.click(screen.getByTestId("billing-change-alert-action"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("billing-change-dialog")).toBeDefined();
  });

  it("draws a warning with no action when the host gives none", () => {
    openWith({ alert: { text: "Today is the period's last day." } });
    expect(screen.getByTestId("billing-change-alert")).toBeDefined();
    expect(screen.queryAllByTestId("billing-change-alert-action")).toHaveLength(0);
  });

  it("draws the button held when the host says so, and a press changes nothing", () => {
    const { props } = openWith({ confirmDisabled: true });
    expect(confirmButton().textContent).toContain("Move now");
    expect(held()).toBe(true);
    fireEvent.click(confirmButton());
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("stands placeholders where the facts go while the figures are read, with no note and the button held", () => {
    const { props } = openWith({ loading: true, facts: [{ label: "Now", value: "$28.11" }], note: "No refund." });
    expect(screen.getByTestId("billing-change-loading")).toBeDefined();
    expect(screen.queryAllByTestId("billing-change-facts")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-change-note")).toHaveLength(0);
    expect(held()).toBe(true);
    fireEvent.click(confirmButton());
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("draws terms with none of them as before: no facts, no note, no warning, the button free", () => {
    const { props } = openWith({});
    expect(screen.queryAllByTestId("billing-change-facts")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-change-note")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-change-alert")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-change-loading")).toHaveLength(0);
    expect(held()).toBe(false);
    fireEvent.click(confirmButton());
    expect(props.onScheduleChange).toHaveBeenCalledTimes(1);
  });
});
