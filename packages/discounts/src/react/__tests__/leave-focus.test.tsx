// @vitest-environment jsdom
import "@12-apps/ui/feedback/StackedModal";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useContext, useState, type JSX } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { DirtyReportContext, DiscountDialog } from "../discount-dialog";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";

/**
 * Where the keyboard is left once the changes are discarded (FUT-9322): on the
 * button that opened the form, so the next Tab goes on from there.
 */

const copy = PT_BR_DISCOUNTS_WEB_COPY;

function ChangedForm(): JSX.Element {
  const report = useContext(DirtyReportContext);
  return (
    <button type="button" data-testid="change" onClick={() => report?.(true)}>
      change
    </button>
  );
}

function Page(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-testid="opener" autoFocus onClick={() => setOpen(true)}>
        open
      </button>
      <DiscountDialog open={open} onClose={() => setOpen(false)} title="Novo desconto" copy={copy}>
        <ChangedForm />
      </DiscountDialog>
    </>
  );
}

afterEach(cleanup);

describe("the focus after the changes are discarded", () => {
  it.each([
    ["the button that discards", () => screen.getByText(copy.steps.chrome.leaveDiscard)],
    ["the question's X", () => screen.getByTestId("discount-leave-confirm-close-button")],
  ])("goes back to the button that opened the form, on %s", async (_which, button) => {
    render(<Page />);
    const opener = screen.getByTestId("opener");
    await waitFor(() => expect(document.activeElement).toBe(opener));
    fireEvent.click(opener);
    const change = await screen.findByTestId("change", undefined, { timeout: 10_000 });
    fireEvent.click(change);
    fireEvent.keyDown(change, { key: "Escape" });
    await screen.findByText(copy.steps.chrome.leaveTitle);

    fireEvent.click(button());

    await waitFor(() => expect(screen.queryByTestId("discount-dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });
});
