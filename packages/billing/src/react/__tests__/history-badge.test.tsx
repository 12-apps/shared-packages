// @vitest-environment jsdom
/** A history row's chip and button, and the host's line in the plan card (FUT-9463). */
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { HistoryRow } from "../types";
import { account } from "./fixtures";
import { ready, renderScreen, slots } from "./render";

afterEach(cleanup);

const OPEN: HistoryRow = { ...account.history[0]!, id: "up", status: "pending", amountCents: 2811 };

describe("a history row's badge and action", () => {
  it("draws no chip and no button for a row that has neither, as before", () => {
    renderScreen();
    expect(screen.queryAllByTestId("billing-history-badge")).toHaveLength(0);
    expect(screen.queryAllByTestId("billing-history-action")).toHaveLength(0);
  });

  it("draws the row's chip with its label", () => {
    renderScreen({ view: ready({ history: [{ ...OPEN, badge: { label: "awaiting payment", tone: "info" } }, ...account.history] }) });
    const [first] = screen.getAllByTestId("billing-history-row");
    expect(within(first!).getByTestId("billing-history-badge").textContent).toContain("awaiting payment");
    expect(screen.getAllByTestId("billing-history-badge")).toHaveLength(1);
  });

  it("draws each chip in its row's tone: neutral never in the error colour", () => {
    const history: HistoryRow[] = [
      { ...OPEN, id: "open", badge: { label: "awaiting payment", tone: "info" } },
      { ...OPEN, id: "lapsed", status: "failed", badge: { label: "expired", tone: "neutral" } },
    ];
    renderScreen({ view: ready({ history }) });
    const [open, lapsed] = screen.getAllByTestId("billing-history-badge");
    expect(open!.className).toContain("colorInfo");
    expect(lapsed!.className).toContain("colorDefault");
    expect(lapsed!.className).not.toContain("colorError");
    expect(lapsed!.className).not.toContain("colorInfo");
  });

  it("calls the row's action on its button", () => {
    const onAction = vi.fn();
    renderScreen({ view: ready({ history: [{ ...OPEN, action: { label: "Pay with Pix", onAction } }] }) });
    const button = screen.getByTestId("billing-history-action");
    expect(button.textContent).toBe("Pay with Pix");
    fireEvent.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});

describe("the plan card's notice", () => {
  it("shows the host's line inside the plan card", () => {
    renderScreen({ slots: { ...slots, planNotice: <output data-testid="host-notice">Waiting for the payment</output> } });
    expect(within(screen.getByTestId("billing-plan-card")).getByTestId("host-notice").textContent).toBe("Waiting for the payment");
  });

  it("shows nothing more with no notice", () => {
    renderScreen();
    expect(screen.getByTestId("billing-plan-card")).toBeTruthy();
    expect(screen.queryAllByTestId("host-notice")).toHaveLength(0);
  });
});
