// @vitest-environment jsdom
/** Every state of the screen: what it shows of what the host hands it. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createWebBilling } from "../create-web-billing";
import { account, formatDate, formatMoney, words } from "./fixtures";
import { deferred, ready, renderScreen, slots } from "./render";

afterEach(cleanup);

const text = (testId: string): string => screen.getByTestId(testId).textContent ?? "";
// A loading button is aria-disabled rather than natively disabled, so it keeps focus.
const disabled = (testId: string): boolean => screen.getByTestId(testId).getAttribute("aria-disabled") === "true";

describe("the ready screen", () => {
  it("shows the total, its breakdown, the next charge, the card and the footnote", () => {
    renderScreen();
    expect(text("billing-total")).toBe("$120.00");
    expect(text("billing-breakdown")).toBe("12 x $10.00");
    expect(text("billing-next-charge")).toContain("Next charge on 2027-01-14");
    expect(text("billing-next-charge")).toContain("$120.00");
    expect(text("billing-payment")).toContain("Card ending 4242");
    expect(screen.getByText("Each unit shows its plan.")).toBeDefined();
  });

  it("lists the history in the order given, each row with the units of THAT charge", () => {
    renderScreen();
    const rows = screen.getAllByTestId("billing-history-row").map((row) => row.textContent);
    expect(rows).toEqual([
      "2026-12-14Max MONTH, 12 units, paid$120.00",
      "2026-11-14Max MONTH, 1 units, paid$10.00",
    ]);
  });

  it("hands the host's plan notice to the plan card", () => {
    renderScreen({ slots: { ...slots, planNotice: <output data-testid="host-plan-notice">Waiting for the Pix</output> } });
    expect(within(screen.getByTestId("billing-plan-card")).getByTestId("host-plan-notice").textContent).toBe("Waiting for the Pix");
  });

  it("says the history is empty in the host's words", () => {
    renderScreen({ view: ready({ history: [] }) });
    expect(screen.getByText("No charge yet")).toBeDefined();
    expect(screen.queryAllByTestId("billing-history-row")).toHaveLength(0);
  });

  it("offers no card replacement to an account paid by Pix", () => {
    renderScreen({ view: ready({ payment: { method: "pix" } }) });
    expect(text("billing-payment")).toContain("Paid by Pix");
    expect(screen.queryAllByTestId("billing-change-card")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-add-card")).toHaveLength(0);
  });

  it("offers a first card from the Pix row when the host words it, through the same card panel", async () => {
    const { props } = renderScreen({ view: ready({ payment: { method: "pix" } }), words: { ...words, addCard: "Add card" } });
    expect(screen.queryAllByTestId("billing-change-card")).toHaveLength(0);
    fireEvent.click(screen.getByTestId("billing-add-card"));
    expect(screen.getByTestId("billing-card-panel")).toBeDefined();
    fireEvent.click(screen.getByText("save card"));
    await waitFor(() => expect(screen.queryByTestId("billing-card-panel")).toBeNull());
    expect(props.onScheduleChange).not.toHaveBeenCalled();
  });

  it("keeps the card row's replace action, never the add one, once a card is on file", () => {
    renderScreen({ words: { ...words, addCard: "Add card" } });
    expect(screen.getByTestId("billing-change-card")).toBeDefined();
    expect(screen.queryAllByTestId("billing-add-card")).toHaveLength(0);
  });

  it("renders what the host puts in the charge-status and identity slots", () => {
    renderScreen({ slots: { ...slots, chargeStatus: <p>refused block</p>, identityRow: <p>identity row</p> } });
    expect(screen.getByText("refused block")).toBeDefined();
    expect(within(screen.getByTestId("billing-plan-card")).getByText("identity row")).toBeDefined();
  });

  it("opens the host's card form in a panel, and closes it once the card is saved", async () => {
    renderScreen();
    fireEvent.click(screen.getByTestId("billing-change-card"));
    fireEvent.click(screen.getByText("save card"));
    await waitFor(() => expect(screen.queryByTestId("billing-card-panel")).toBeNull());
  });

  it("trades the change dialog for its own card panel when a refusal's action asks for a card", async () => {
    const target = { kind: "PLAN" as const, plan: "max", interval: "YEAR" as const };
    const refused = (thenChange: boolean) => ({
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
    const askCard = async (thenChange: boolean) => {
      const rendered = renderScreen({ words: refused(thenChange) });
      fireEvent.click(screen.getByTestId("billing-change-plan"));
      fireEvent.click(screen.getByTestId("billing-change-alert-action"));
      await waitFor(() => expect(screen.queryByTestId("billing-change-dialog")).toBeNull());
      fireEvent.click(within(screen.getByTestId("billing-card-panel")).getByText("save card"));
      await waitFor(() => expect(screen.queryByTestId("billing-card-panel")).toBeNull());
      return rendered.props;
    };
    expect((await askCard(true)).onScheduleChange).toHaveBeenCalledWith(target);
    cleanup();
    expect((await askCard(false)).onScheduleChange).not.toHaveBeenCalled();
  });

  it("reads No next charge, with no amount, once the change is to free", () => {
    const scheduled = { target: { kind: "FREE" as const }, effectiveAt: new Date("2027-01-14T12:00:00Z") };
    renderScreen({ view: ready({ nextCharge: null, scheduled }) });
    expect(text("billing-next-charge")).toBe("No next chargeValid until 2027-01-14");
    expect(text("billing-pending")).toContain("Moves to free on 2027-01-14");
  });

  it("words the no-charge row without a date when no change waits", () => {
    renderScreen({ view: ready({ nextCharge: null }) });
    expect(text("billing-next-charge")).toContain("Valid until -");
  });
});

describe("the change steps of the ready screen", () => {
  const confirmOption = (index: number): void => {
    fireEvent.click(screen.getByTestId("billing-change-plan"));
    fireEvent.click(screen.getAllByRole("radio")[index] as HTMLElement);
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
  };

  it("closes the dialog once the host has the change", async () => {
    const attempt = deferred();
    renderScreen({ onScheduleChange: vi.fn(() => attempt.promise) });
    confirmOption(1);
    expect(screen.getByTestId("billing-change-dialog")).toBeDefined();
    attempt.resolve();
    await waitFor(() => expect(screen.queryByTestId("billing-change-dialog")).toBeNull());
  });

  it("asks a month paid by Pix for a card first, then marks the change with no failure shown", async () => {
    const attempt = deferred();
    const onScheduleChange = vi.fn(() => attempt.promise);
    renderScreen({
      view: ready({ plan: { id: "legacy", name: "Legacy", interval: "MONTH" }, payment: { method: "pix" } }),
      onScheduleChange,
    });
    fireEvent.click(screen.getByTestId("billing-change-plan"));
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    fireEvent.click(screen.getAllByRole("radio")[0] as HTMLElement);
    expect(screen.getByTestId("billing-change-dialog")).toBeDefined();
    fireEvent.click(screen.getByTestId("billing-confirm-change"));
    await waitFor(() => expect(screen.queryByTestId("billing-change-dialog")).toBeNull());
    expect(onScheduleChange).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByTestId("billing-card-panel")).getByText("save card"));
    expect(onScheduleChange).toHaveBeenCalledWith({ kind: "PLAN", plan: "max", interval: "MONTH" });
    await waitFor(() => expect(disabled("billing-change-plan")).toBe(true));
    attempt.resolve();
    await waitFor(() => expect(disabled("billing-change-plan")).toBe(false));
    await waitFor(() => expect(screen.queryByText(words.changeFailed)).toBeNull());
  });
});

describe("loading and a failed read", () => {
  it("shows the skeleton of the two cards and names itself", () => {
    renderScreen({ view: { status: "loading" } });
    expect(screen.getByRole("status").getAttribute("aria-label")).toBe("Loading the plan");
    expect(screen.queryAllByTestId("billing-plan-card")).toHaveLength(0);
  });

  it("offers retry, disabled while pending and enabled again after a rejection", async () => {
    const attempt = deferred();
    const onRetry = vi.fn(() => attempt.promise);
    renderScreen({ view: { status: "error" }, onRetry });
    expect(screen.getByText("The plan could not be read")).toBeDefined();
    fireEvent.click(screen.getByTestId("billing-retry"));
    fireEvent.click(screen.getByTestId("billing-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(disabled("billing-retry")).toBe(true);
    attempt.reject(new Error("still down"));
    await waitFor(() => expect(disabled("billing-retry")).toBe(false));
  });
});

describe("the bound screen of the web surface", () => {
  it("takes the words and formatters once", () => {
    const { PlanScreen } = createWebBilling({ words, formatMoney, formatDate });
    const settle = async () => undefined;
    render(
      <PlanScreen
        view={{ status: "ready", account, options: [] }}
        slots={slots}
        onScheduleChange={settle}
        onUndoChange={settle}
        onRetry={settle}
      />,
    );
    expect(screen.getByTestId("billing-total").textContent).toBe("$120.00");
  });
});
