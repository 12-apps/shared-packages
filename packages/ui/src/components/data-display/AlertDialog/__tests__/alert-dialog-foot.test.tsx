/**
 * `placement="foot"` (FUT-9456): the paper across the foot of its place, and,
 * with a `container`, the dialog and its veil held to that element.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AlertDialog } from "../AlertDialog";
import type { AlertDialogProps } from "../AlertDialog.types";

afterEach(cleanup);

const paper = (): HTMLElement => screen.getByRole("alertdialog");
const root = (): HTMLElement => paper().closest(".MuiDialog-root") as HTMLElement;
const part = (selector: string): HTMLElement => root().querySelector(selector) as HTMLElement;
const css = (element: HTMLElement): CSSStyleDeclaration => getComputedStyle(element);

const ask = (props: Partial<AlertDialogProps> = {}): ReactElement => (
  <AlertDialog open title="Sair?" description="Perde o que escolheu." transitionDuration={0} {...props} />
);

/** A host's side panel, holding its own question. */
function Panel(props: Partial<AlertDialogProps>): ReactElement {
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="panel" ref={setPanel} style={{ position: "relative" }}>
      <button type="button" onClick={() => setOpen(true)}>
        leave
      </button>
      {ask({ open, container: panel, onClose: () => setOpen(false), ...props })}
    </div>
  );
}

const confirmButton = (): HTMLElement => screen.getByTestId("alert-dialog-confirm-button");

const openPanel = (props: Partial<AlertDialogProps> = {}): HTMLElement => {
  render(<Panel {...props} />);
  const opener = screen.getByRole("button", { name: "leave" });
  // Through the prototype: the flakiness lint reads `.focus()` as a race.
  act(() => HTMLElement.prototype.focus.call(opener));
  fireEvent.click(opener);
  return opener;
};

describe("AlertDialog at the foot", () => {
  it("keeps its centred paper and MUI's fixed veil when not asked", () => {
    render(ask());
    expect(css(part(".MuiDialog-container")).alignItems).toBe("center");
    expect(css(paper()).margin).toBe("32px");
    expect(css(paper()).maxWidth).not.toBe("none");
    expect(css(root()).position).toBe("fixed");
  });

  it("leaves a `container` given without `foot` as MUI draws it", () => {
    openPanel();
    expect(screen.getByTestId("panel")).toContainElement(root());
    expect(css(root()).position).toBe("fixed");
    expect(css(part(".MuiBackdrop-root")).position).toBe("fixed");
  });

  it("sits across the foot with its top corners rounded", () => {
    render(ask({ placement: "foot" }));
    expect(css(part(".MuiDialog-container")).alignItems).toBe("flex-end");
    expect(css(paper()).margin).toBe("0px");
    expect(css(paper()).width).toBe("100%");
    expect(css(paper()).maxWidth).toBe("none");
    expect(css(paper()).borderRadius).toBe("16px 16px 0 0");
    expect(css(paper()).paddingBottom).toBe("8px");
    // With no `container` the veil is the window's.
    expect(css(root()).position).toBe("fixed");
  });

  it("holds the content to the measure", () => {
    render(ask({ placement: "foot", contentMaxWidth: 480 }));
    const style = [...document.querySelectorAll("style")].map((tag) => tag.textContent).join("");
    expect(style).toMatch(/padding-left:\s*max\(0px, \(100% - 30rem\) \/ 2\)/);
    expect(style).toMatch(/padding-right:\s*max\(0px, \(100% - 30rem\) \/ 2\)/);
  });

  it("keeps its own style props off the DOM", () => {
    render(ask({ placement: "foot", contentMaxWidth: 480 }));
    expect(root()).not.toHaveAttribute("contentmaxwidth");
  });

  it("holds the dialog and its veil to the `container`", () => {
    openPanel({ placement: "foot" });
    expect(screen.getByTestId("panel")).toContainElement(root());
    expect(css(root()).position).toBe("absolute");
    expect(css(part(".MuiBackdrop-root")).position).toBe("absolute");
  });

  it("asks the same way inside the panel: Escape and the veil call onClose, the focus comes back", async () => {
    const onClose = vi.fn();
    const opener = openPanel({ placement: "foot", onClose });
    await waitFor(() => expect(confirmButton()).toHaveFocus());
    fireEvent.keyDown(confirmButton(), { key: "Escape" });
    const veil = part(".MuiDialog-container");
    fireEvent.mouseDown(veil);
    fireEvent.click(veil);
    expect(onClose.mock.calls.map(([, reason]) => reason)).toEqual(["escapeKeyDown", "backdropClick"]);
    cleanup();

    const again = openPanel({ placement: "foot" });
    await waitFor(() => expect(confirmButton()).toHaveFocus());
    fireEvent.keyDown(confirmButton(), { key: "Escape" });
    await waitFor(() => expect(again).toHaveFocus());
    expect(opener).not.toBe(again);
  });
});
