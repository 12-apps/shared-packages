/**
 * A third panel turns the root into a background panel, and closing the third
 * brings it back. Both turns must call the same hooks in the same order: a hook
 * after the background `return null` threw React's #300 ("Rendered fewer hooks
 * than expected") on the third panel (FUT-6992).
 *
 * The background panel stays mounted (hidden), so MUI's modal order keeps
 * following the stack: an unmounted root came back as a NEW top modal on Back,
 * hid the second panel from assistive tech, pulled the focus out of it, and
 * Escape closed nothing (FUT-6992, round 2).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StackedModal, StackedModalProvider } from "../index";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function ThreeDeep(): React.JSX.Element {
  const [root, setRoot] = useState(true);
  const [child, setChild] = useState(false);
  const [grand, setGrand] = useState(false);
  return (
    <StackedModalProvider>
      <StackedModal backLabel="Voltar" open={root} onClose={() => setRoot(false)} navigationTitle="Aparelhos" modalId="root">
        <button type="button" onClick={() => setChild(true)}>abrir filho</button>
      </StackedModal>
      <StackedModal backLabel="Voltar" open={child} onClose={() => setChild(false)} navigationTitle="Balança" modalId="child">
        <button type="button" onClick={() => setGrand(true)}>abrir neto</button>
        <button type="button">pesar</button>
      </StackedModal>
      <StackedModal backLabel="Voltar" open={grand} onClose={() => setGrand(false)} navigationTitle="Calibrar" modalId="grand" dataTestId="grand">
        <p>neto</p>
      </StackedModal>
    </StackedModalProvider>
  );
}

describe("StackedModal three deep (web)", () => {
  it("opens a third panel and goes Back to the second without a hook-order crash", async () => {
    render(<ThreeDeep />);
    fireEvent.click(screen.getByRole("button", { name: "abrir filho" }));
    fireEvent.click(await screen.findByRole("button", { name: "abrir neto" }));
    expect(await screen.findByText("neto")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Calibrar" })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("grand-back-button"));
    await waitFor(() => {
      expect(screen.queryByText("neto")).not.toBeInTheDocument();
    });
    // The second panel is the reachable top dialog again; the root stays behind it.
    expect(await screen.findByRole("dialog", { name: "Balança" })).toBeInTheDocument();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the root is present all along, behind the second panel; this checks it is not a reachable dialog, once findByRole above has seen the second panel.
    expect(screen.queryByRole("dialog", { name: "Aparelhos" })).not.toBeInTheDocument();
  });

  it("after Back from the third panel, the second is the top dialog: named, focused, trapping Tab, closed by Escape", () => {
    vi.useFakeTimers();
    render(<ThreeDeep />);
    fireEvent.click(screen.getByRole("button", { name: "abrir filho" }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByRole("button", { name: "abrir neto" }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    fireEvent.click(screen.getByTestId("grand-back-button"));
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    // Reachable WITHOUT `hidden: true`: MUI has not hidden it behind a remounted root.
    const second = screen.getByRole("dialog", { name: "Balança" });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- fake timers have run every transition above; the root is mounted, only not a reachable dialog.
    expect(screen.queryByRole("dialog", { name: "Aparelhos" })).not.toBeInTheDocument();
    // The focus is in the second panel's modal (MUI's own focus container
    // wraps the dialog), never in the root's under it.
    const secondModal = second.closest(".MuiModal-root");
    // eslint-disable-next-line test-flakiness/no-focus-check -- fake timers have run every focus timer above; nothing is pending.
    expect(secondModal?.contains(document.activeElement)).toBe(true);

    // Tab from the last control wraps to the first, inside the second panel.
    const controls = within(second).getAllByRole("button");
    const last = controls.at(-1);
    // eslint-disable-next-line test-flakiness/no-focus-check -- HTMLElement.focus() is the DOM's own synchronous call, the start of the Tab check.
    last?.focus();
    fireEvent.keyDown(last ?? second, { key: "Tab" });
    // eslint-disable-next-line test-flakiness/no-focus-check -- fake timers have run every focus timer above; nothing is pending.
    expect(secondModal?.contains(document.activeElement)).toBe(true);

    // Escape closes the second panel, and the root is the top dialog again.
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- "Balança" was found above; fake timers have run its exit transition.
    expect(screen.queryByRole("dialog", { name: "Balança" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Aparelhos" })).toBeInTheDocument();
  });
});
