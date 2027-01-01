// @vitest-environment jsdom
/** The extend dialog's two fields on a page (FUT-9322): Enter confirms, and the date asks for digits alone. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BulkExtendDialog } from "../bulk-extend-dialog";
import { completeWebCopy } from "../copy-fallback";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";

const COPY = completeWebCopy(PT_BR_DISCOUNTS_WEB_COPY, "pt-BR").bulk;
/** The dialog's surface is a chunk of its own: whichever case runs first waits for its import. */
const SURFACE_LOADED = { timeout: 10_000 };

function open() {
  const onConfirm = vi.fn();
  render(<BulkExtendDialog ids={["d0", "d1"]} copy={COPY} today="2026-12-15" onConfirm={onConfirm} onCancel={() => {}} />);
  return onConfirm;
}

async function openDate(): Promise<HTMLInputElement> {
  fireEvent.click(await screen.findByText(COPY.modeDate, {}, SURFACE_LOADED));
  return screen.findByTestId<HTMLInputElement>("bulk-extend-date");
}

const enter = (field: HTMLElement): void => void fireEvent.keyDown(field, { key: "Enter" });

afterEach(cleanup);

describe("the extend dialog's fields, in a browser", () => {
  it("Enter in the days confirms, like the button", async () => {
    const onConfirm = open();
    const days = await screen.findByTestId("bulk-extend-days", {}, SURFACE_LOADED);
    fireEvent.change(days, { target: { value: "10" } });
    enter(days);
    expect(onConfirm.mock.calls).toEqual([[{ operation: "extendWindow", ids: ["d0", "d1"], days: 10 }]]);
  });

  it("Enter in the date confirms, like the button", async () => {
    const onConfirm = open();
    const date = await openDate();
    fireEvent.change(date, { target: { value: "31122026" } });
    enter(date);
    expect(onConfirm.mock.calls).toEqual([[{ operation: "extendWindow", ids: ["d0", "d1"], endsOn: "2026-12-31" }]]);
  });

  it("the date asks for the digit keys, takes ten characters and offers no past answers", async () => {
    open();
    const date = await openDate();
    expect(date.inputMode).toBe("numeric");
    expect(date.maxLength).toBe(10);
    expect(date.autocomplete).toBe("off");
  });
});
