/**
 * The bulk actions of the list on a device (FUT-9322): the host's report gets
 * what the server said, row by row, and "Estender validade…" sends only a
 * number of days or a day that can be right.
 */
import { cleanup, configure, fireEvent, screen, waitFor } from "@testing-library/react";
import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DiscountBulkResult, DiscountBulkRow } from "../../bulk";
import { BulkExtendDialog } from "../bulk-extend-dialog";
import { completeWebCopy } from "../copy-fallback";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsBulkRequest, DiscountsBulkSlotProps } from "../use-discounts-bulk";

import { device, mount, type DeviceHost } from "./device-fixture.native";

configure({ asyncUtilTimeout: 5_000 });

const COPY = completeWebCopy(PT_BR_DISCOUNTS_WEB_COPY, "pt-BR").bulk;

/** A host's report: the answer of each row, or nothing yet. */
function Report({ state, children }: DiscountsBulkSlotProps): JSX.Element {
  return (
    <>
      <output data-testid="report">{JSON.stringify(state)}</output>
      {children}
    </>
  );
}

const row = (id: string, over: Partial<DiscountBulkRow>): DiscountBulkRow => ({
  id,
  name: id,
  status: "ok",
  code: "activated",
  message: "Ativado.",
  retryable: false,
  ...over,
});

describe("several rules at once", () => {
  afterEach(cleanup);

  async function openActions(host: DeviceHost): Promise<void> {
    mount(<host.Screen />);
    fireEvent.click(await screen.findByTestId("discounts-grid-select-all"));
    fireEvent.click(await screen.findByTestId("discounts-bulk-actions"));
  }

  it("are activated together, and the report says which one the server refused", async () => {
    const host = device({ bulkSlot: Report });
    const result: DiscountBulkResult = {
      operation: "setActive",
      validateOnly: false,
      counts: { ok: 1, unchanged: 0, skipped: 0, failed: 1 },
      rows: [row("d-paused", {}), row("d-combo", { status: "failed", message: "Tente de novo.", retryable: true })],
    };
    host.answer({ ok: true, data: result });
    await openActions(host);
    fireEvent.click(await screen.findByText(COPY.activateAll));

    await waitFor(() => expect(screen.getByTestId("report").textContent).toContain("Tente de novo."));
    expect(host.sent.map(({ method, path }) => `${method} ${path}`)).toEqual(["POST /bulk"]);
    expect(host.sent[0]?.body).toMatchObject({ operation: "setActive", active: true });
  });

  it("are not offered the three actions with no report to say what happened", async () => {
    await openActions(device());
    expect(await screen.findByText(PT_BR_DISCOUNTS_WEB_COPY.actions.delete)).toBeTruthy();
    expect(screen.queryAllByText(COPY.activateAll)).toHaveLength(0);
  });
});

describe("\"Estender validade…\" on a device", () => {
  const confirmed = vi.fn<(request: DiscountsBulkRequest) => void>();
  const cancelled = vi.fn<() => void>();
  beforeEach(() => {
    mount(
      <BulkExtendDialog ids={["a", "b"]} copy={COPY} today="2026-11-10" onConfirm={confirmed} onCancel={cancelled} />,
    );
  });
  afterEach(() => {
    cleanup();
    confirmed.mockClear();
    cancelled.mockClear();
  });

  const press = (testId: string): void => void fireEvent.click(screen.getByTestId(testId));
  const field = (testId: string): HTMLInputElement => {
    const found = screen.getByTestId(testId);
    return found instanceof HTMLInputElement ? found : (found.querySelector("input") as HTMLInputElement);
  };
  const type = (testId: string, value: string): void => void fireEvent.change(field(testId), { target: { value } });
  const toDate = (): void => void fireEvent.click(screen.getByText(COPY.modeDate));

  it("adds the days it opens with", () => {
    press("discount-bulk-extend-confirm");
    expect(confirmed).toHaveBeenCalledWith({ operation: "extendWindow", ids: ["a", "b"], days: 7 });
  });

  it("asks for the days when there are none, and sends nothing", () => {
    type("bulk-extend-days", "");
    press("discount-bulk-extend-confirm");
    expect(screen.getByText(COPY.daysRequired)).toBeTruthy();
    expect(confirmed).not.toHaveBeenCalled();
  });

  it("sends a day typed as digits", async () => {
    toDate();
    type("bulk-extend-date", "20112026");
    await waitFor(() => expect(field("bulk-extend-date").value).toBe("20/11/2026"));
    press("discount-bulk-extend-confirm");
    expect(confirmed).toHaveBeenCalledWith({ operation: "extendWindow", ids: ["a", "b"], endsOn: "2026-11-20" });
  });

  it.each([
    ["nothing", "", COPY.dateIncomplete],
    ["half a day", "2011", COPY.dateIncomplete],
    ["a day no month has", "31022027", COPY.dateInvalid],
    ["yesterday", "09112026", COPY.datePast],
  ])("refuses %s, and says why", (_what, typed, reason) => {
    toDate();
    if (typed !== "") type("bulk-extend-date", typed);
    press("discount-bulk-extend-confirm");
    expect(screen.getByText(reason)).toBeTruthy();
    expect(confirmed).not.toHaveBeenCalled();
  });

  it("takes today, the first day that can be right", () => {
    toDate();
    type("bulk-extend-date", "10112026");
    press("discount-bulk-extend-confirm");
    expect(confirmed).toHaveBeenCalledWith({ operation: "extendWindow", ids: ["a", "b"], endsOn: "2026-11-10" });
  });

  it("confirms from the keyboard's own key", () => {
    fireEvent.keyDown(field("bulk-extend-days"), { key: "Enter" });
    expect(confirmed).toHaveBeenCalledTimes(1);
  });

  it("confirms the date from the keyboard's own key, once", () => {
    toDate();
    type("bulk-extend-date", "20112026");
    fireEvent.keyDown(field("bulk-extend-date"), { key: "Enter" });
    expect(confirmed.mock.calls).toEqual([[{ operation: "extendWindow", ids: ["a", "b"], endsOn: "2026-11-20" }]]);
  });

  it("closes with nothing sent", () => {
    press("discount-bulk-extend-cancel");
    expect(cancelled).toHaveBeenCalledTimes(1);
    expect(confirmed).not.toHaveBeenCalled();
  });
});
