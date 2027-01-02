// @vitest-environment jsdom
import "@12-apps/ui/feedback/StackedModal";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useContext, useState, type JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DirtyReportContext, DiscountDialog } from "../discount-dialog";
import { PT_BR_DISCOUNTS_WEB_COPY } from "../pt-BR";

/**
 * The keyboard and the question that guards a changed form (FUT-9322): where it
 * starts, what Escape closes, and where a discard leaves it: on the button that
 * opened the form, so the next Tab goes on from there. The Enter that answered,
 * still held, presses nothing: not that button, and not the save of a form kept.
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

const sent = vi.fn();

/** A saved discount: complete, so Enter in its field saves it. */
function SavedForm(): JSX.Element {
  const report = useContext(DirtyReportContext);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        sent();
      }}
    >
      <input data-testid="change" defaultValue="Esgotada" onChange={() => report?.(true)} />
    </form>
  );
}

function Page({ form = <ChangedForm /> }: { form?: JSX.Element }): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-testid="opener" autoFocus onClick={() => setOpen(true)}>
        open
      </button>
      <button type="button" data-testid="save-lands" onClick={() => setOpen(false)}>
        the server answered
      </button>
      <DiscountDialog open={open} onClose={() => setOpen(false)} title="Novo desconto" copy={copy}>
        {form}
      </DiscountDialog>
    </>
  );
}

afterEach(() => {
  cleanup();
  sent.mockClear();
});

/** The form opened from its button, changed, and the way out asked for. */
async function askToLeave(): Promise<HTMLElement> {
  const opener = screen.getByTestId("opener");
  fireEvent.click(opener);
  const change = await screen.findByTestId("change", undefined, { timeout: 10_000 });
  fireEvent.click(change);
  fireEvent.keyDown(change, { key: "Escape" });
  return screen.findByTestId("discount-leave-confirm");
}
/** One keydown, as a browser sends it: Enter presses the button it is on, or saves from a field, unless something kept the key. */
function enterDown(on: Element, repeat: boolean): void {
  if (!fireEvent.keyDown(on, { key: "Enter", repeat })) return;
  if (on instanceof HTMLInputElement) on.form?.requestSubmit();
  else fireEvent.click(on);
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

describe("a save that lands while the question is open", () => {
  it("takes the question with the form, and the next form opens with none", async () => {
    render(<Page />);
    await askToLeave();
    fireEvent.click(screen.getByTestId("save-lands"));
    await gone("discount-dialog");

    fireEvent.click(screen.getByTestId("opener"));
    await screen.findByTestId("change", undefined, { timeout: 10_000 });
    await gone("discount-leave-confirm");
  });
});

describe("the Enter that discarded, still held", () => {
  /** Whether a repeat of `key` reaches the page. */
  const repeats = (key: string): boolean => fireEvent.keyDown(document.body, { key, repeat: true });
  const discardButton = (): HTMLElement => screen.getByRole("button", { name: copy.steps.chrome.leaveDiscard });
  const cross = (): HTMLElement => screen.getByTestId("discount-leave-confirm-close-button");

  /** Discarded by Enter on `button`, the key still down and the focus back on the opener. */
  async function discardHolding(button: () => HTMLElement): Promise<HTMLElement> {
    await askToLeave();
    enterDown(button(), false);
    await gone("discount-dialog");
    const opener = screen.getByTestId("opener");
    await waitFor(() => expect(document.activeElement).toBe(opener));
    return opener;
  }

  it.each([
    ["the button that discards", discardButton],
    ["the question's X", cross],
  ])("presses nothing with its repeats, on %s", async (_which, button) => {
    render(<Page />);
    const opener = await discardHolding(button);
    enterDown(opener, true);
    enterDown(opener, true);
    await gone("discount-dialog");
  });

  it.each([
    ["once it is released", true],
    ["when its release was lost", false],
  ])("opens the form with a fresh press, %s", async (_when, released) => {
    render(<Page />);
    const opener = await discardHolding(discardButton);
    enterDown(opener, true);
    if (released) fireEvent.keyUp(opener, { key: "Enter" });
    enterDown(opener, false);
    expect(await screen.findByTestId("discount-dialog")).toBeTruthy();
  });

  it.each([
    ["the key is released", () => void fireEvent.keyUp(document.body, { key: "Enter" })],
    ["the window loses the focus", () => void fireEvent.blur(window)],
    ["the page goes away", cleanup],
  ])("is listened for no more after %s", async (_when, end) => {
    render(<Page />);
    await discardHolding(discardButton);
    expect(repeats("Enter")).toBe(false);
    end();
    expect(repeats("Enter")).toBe(true);
  });

  it("holds back no other key", async () => {
    render(<Page />);
    await discardHolding(discardButton);
    expect(repeats("Tab")).toBe(true);
    expect(repeats("Enter")).toBe(false);
  });

  it("is not waited for after a discard by mouse", async () => {
    render(<Page />);
    await askToLeave();
    enterDown(screen.getByTestId("change"), false);
    fireEvent.keyUp(document.body, { key: "Enter" });
    fireEvent.click(discardButton());
    await gone("discount-dialog");
    expect(repeats("Enter")).toBe(true);
  });

  it("is not taken for held at the next question, once one was answered by it", async () => {
    render(<Page />);
    const opener = await discardHolding(discardButton);
    fireEvent.keyUp(opener, { key: "Enter" });
    await askToLeave();
    fireEvent.click(discardButton());
    await gone("discount-dialog");
    expect(repeats("Enter")).toBe(true);
  });

  it("is listened for only while the question is up", async () => {
    const listen = vi.spyOn(window, "addEventListener");
    const heard = (): number => listen.mock.calls.filter(([type]) => type === "keyup").length;
    render(<Page />);
    expect(heard()).toBe(0);
    await askToLeave();
    expect(heard()).toBe(1);
    listen.mockRestore();
  });

  it("keeps its repeats from whoever else listens on the page", async () => {
    const other = vi.fn();
    render(<Page />);
    await discardHolding(discardButton);
    document.addEventListener("keydown", other);
    repeats("Enter");
    expect(other).not.toHaveBeenCalled();
    repeats("Tab");
    expect(other).toHaveBeenCalledTimes(1);
    document.removeEventListener("keydown", other);
  });

  it("takes its listeners off the window once it is released", async () => {
    const listen = vi.spyOn(window, "addEventListener");
    const unlisten = vi.spyOn(window, "removeEventListener");
    /** The page's other listeners stay, so what counts is what the release takes off. */
    const left = (type: string): number => {
      const removed = unlisten.mock.calls.filter((call) => call[0] === type).map((call) => call[1]);
      return listen.mock.calls.filter((call) => call[0] === type && !removed.includes(call[1])).length;
    };
    render(<Page />);
    const opener = await discardHolding(discardButton);
    const [keyup, blur] = [left("keyup"), left("blur")];
    fireEvent.keyUp(opener, { key: "Enter" });
    expect([keyup - left("keyup"), blur - left("blur")]).toEqual([1, 1]);
    listen.mockRestore();
    unlisten.mockRestore();
  });
});

describe("the Enter that stayed, still held", () => {
  const stay = (): HTMLElement => screen.getByRole("button", { name: copy.steps.chrome.leaveStay });

  /** A saved discount renamed, the way out asked for, and "stay" pressed with an Enter that is still down. */
  async function stayHolding(): Promise<HTMLInputElement> {
    render(<Page form={<SavedForm />} />);
    fireEvent.click(screen.getByTestId("opener"));
    const field = await screen.findByTestId<HTMLInputElement>("change", undefined, { timeout: 10_000 });
    fireEvent.change(field, { target: { value: "Xis" } });
    fireEvent.keyDown(field, { key: "Escape" });
    await screen.findByTestId("discount-leave-confirm");
    enterDown(stay(), false);
    await gone("discount-leave-confirm");
    return field;
  }

  it("saves nothing with its repeats: the form stays, with what was typed", async () => {
    const field = await stayHolding();
    enterDown(field, true);
    enterDown(field, true);
    expect(sent).not.toHaveBeenCalled();
    expect(screen.getByTestId("discount-dialog")).toBeTruthy();
    expect(field.value).toBe("Xis");
  });

  it("saves once with a fresh press, after the release", async () => {
    const field = await stayHolding();
    enterDown(field, true);
    fireEvent.keyUp(field, { key: "Enter" });
    enterDown(field, false);
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("the Enter that asked, still held", () => {
  it("ends with the question up, though a repeat answered it", async () => {
    render(<Page />);
    fireEvent.click(screen.getByTestId("opener"));
    fireEvent.click(await screen.findByTestId("change", undefined, { timeout: 10_000 }));
    const cross = screen.getByTestId("discount-dialog-close-button");

    enterDown(cross, false);
    enterDown(await screen.findByRole("button", { name: copy.steps.chrome.leaveStay }), true);
    await gone("discount-leave-confirm");
    enterDown(cross, true);

    expect(await screen.findByTestId("discount-leave-confirm")).toBeTruthy();
  });
});
