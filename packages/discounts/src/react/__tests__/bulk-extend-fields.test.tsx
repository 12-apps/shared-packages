// @vitest-environment jsdom
/** The extend dialog's two fields on a page (FUT-9322): Enter confirms, and the date asks for digits alone. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState, type JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BulkExtendDialog } from "../bulk-extend-dialog";
import { completeWebCopy } from "../copy-fallback";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";
import type { DiscountsBulkRequest } from "../use-discounts-bulk";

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

  /** Every way a person presses Enter that confirmed before the dialog was shared with a phone. */
  const PRESSES = [
    ["alone", {}],
    ["with Shift", { shiftKey: true }],
    ["with Ctrl", { ctrlKey: true }],
    ["with Alt", { altKey: true }],
    ["with Meta", { metaKey: true }],
    ["while a word is being composed", { isComposing: true }],
  ] as const;

  it.each(PRESSES)("Enter %s sends the days once", async (_how, held) => {
    const onConfirm = open();
    const days = await screen.findByTestId("bulk-extend-days", {}, SURFACE_LOADED);
    fireEvent.change(days, { target: { value: "10" } });
    // `false`: the press is spent here, so it submits no form around the dialog.
    expect(fireEvent.keyDown(days, { key: "Enter", ...held })).toBe(false);
    expect(onConfirm.mock.calls).toEqual([[{ operation: "extendWindow", ids: ["d0", "d1"], days: 10 }]]);
  });

  it.each(PRESSES)("Enter %s sends the date once", async (_how, held) => {
    const onConfirm = open();
    const date = await openDate();
    fireEvent.change(date, { target: { value: "31122026" } });
    expect(fireEvent.keyDown(date, { key: "Enter", ...held })).toBe(false);
    expect(onConfirm.mock.calls).toEqual([[{ operation: "extendWindow", ids: ["d0", "d1"], endsOn: "2026-12-31" }]]);
  });

  it.each(PRESSES)("Enter %s with no days says what is missing, and sends nothing", async (_how, held) => {
    const onConfirm = open();
    const days = await screen.findByTestId("bulk-extend-days", {}, SURFACE_LOADED);
    fireEvent.change(days, { target: { value: "" } });
    fireEvent.keyDown(days, { key: "Enter", ...held });
    expect(screen.getByText(COPY.daysRequired)).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("any other key in a field sends nothing", async () => {
    const onConfirm = open();
    const days = await screen.findByTestId("bulk-extend-days", {}, SURFACE_LOADED);
    expect(fireEvent.keyDown(days, { key: "Tab" })).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("Enter on a choice of the row is the choice's own, and sends nothing", async () => {
    const onConfirm = open();
    const choice = await screen.findByText(COPY.modeDate, {}, SURFACE_LOADED);
    expect(fireEvent.keyDown(choice, { key: "Enter" })).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("a second Enter while the first is on its way sends nothing more", async () => {
    const sent: DiscountsBulkRequest[] = [];
    // The screen's own way: the selection leaves as the request does, and the panel takes its time to go.
    function Screen(): JSX.Element {
      const [ids, setIds] = useState<readonly string[] | null>(["d0", "d1"]);
      const confirm = (request: DiscountsBulkRequest): void => {
        sent.push(request);
        setIds(null);
      };
      return <BulkExtendDialog ids={ids} copy={COPY} today="2026-12-15" onConfirm={confirm} onCancel={() => {}} />;
    }
    render(<Screen />);
    const days = await screen.findByTestId("bulk-extend-days", {}, SURFACE_LOADED);
    enter(days);
    enter(days);
    expect(sent).toEqual([{ operation: "extendWindow", ids: ["d0", "d1"], days: 7 }]);
  });
});
