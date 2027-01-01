// @vitest-environment jsdom
import "@12-apps/ui/feedback/StackedModal";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useContext, useState, type JSX } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { DirtyReportContext, DiscountDialog } from "../discount-dialog";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";

/**
 * The keyboard and the question that guards a changed form (FUT-9322): where it
 * starts, what Escape closes, and where a discard leaves it: on the button that
 * opened the form, so the next Tab goes on from there.
 */

const words = PT_BR_DISCOUNTS_WEB_COPY;
const CLOSE = "Fechar esta janela";
const copy = { ...words, form: { ...words.form, dialog: { ...words.form.dialog, close: CLOSE } } };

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

/** The form opened from its button, changed, and the way out asked for. */
async function askToLeave(): Promise<HTMLElement> {
  const opener = screen.getByTestId("opener");
  fireEvent.click(opener);
  const change = await screen.findByTestId("change", undefined, { timeout: 10_000 });
  fireEvent.click(change);
  fireEvent.keyDown(change, { key: "Escape" });
  return screen.findByTestId("discount-leave-confirm");
}
const gone = (testId: string): Promise<void> => waitFor(() => expect(screen.queryByTestId(testId)).toBeNull());

describe("the keyboard in the question", () => {
  it("hears the host's words on the question's X", async () => {
    render(<Page />);
    await askToLeave();
    expect(screen.getByTestId("discount-leave-confirm-close-button").getAttribute("aria-label")).toBe(CLOSE);
  });

  it("starts on the button that stays", async () => {
    render(<Page />);
    await askToLeave();
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId("discount-leave-confirm-confirm-button")),
    );
  });

  it("closes only the question on Escape", async () => {
    render(<Page />);
    fireEvent.keyDown(await askToLeave(), { key: "Escape" });
    await gone("discount-leave-confirm");
    expect(screen.getByTestId("discount-dialog")).toBeTruthy();
  });
});

describe("after the changes are discarded", () => {
  it.each([
    ["the button that discards", () => screen.getByText(copy.steps.chrome.leaveDiscard)],
    ["the question's X", () => screen.getByTestId("discount-leave-confirm-close-button")],
  ])("gives the focus back to the button that opened the form, on %s", async (_which, button) => {
    render(<Page />);
    const opener = screen.getByTestId("opener");
    await waitFor(() => expect(document.activeElement).toBe(opener));
    await askToLeave();

    fireEvent.click(button());

    await gone("discount-dialog");
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("asks nothing of the next form while it is unchanged", async () => {
    render(<Page />);
    await askToLeave();
    fireEvent.click(screen.getByText(copy.steps.chrome.leaveDiscard));
    await gone("discount-dialog");

    fireEvent.click(screen.getByTestId("opener"));
    const field = await screen.findByTestId("change", undefined, { timeout: 10_000 });
    await gone("discount-leave-confirm");
    fireEvent.keyDown(field, { key: "Escape" });
    await gone("discount-dialog");
    await gone("discount-leave-confirm");
  });
});
