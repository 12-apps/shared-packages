/**
 * A third panel turns the root into a background panel, which draws nothing,
 * and closing the third brings it back. Both turns must call the same hooks
 * in the same order: a hook after the background `return null` threw React's
 * #300 ("Rendered fewer hooks than expected") on the third panel (FUT-6992).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { StackedModal, StackedModalProvider } from "../index";

afterEach(cleanup);

function ThreeDeep(): React.JSX.Element {
  const [child, setChild] = useState(false);
  const [grand, setGrand] = useState(false);
  return (
    <StackedModalProvider>
      <StackedModal backLabel="Voltar" open onClose={() => undefined} navigationTitle="Aparelhos" modalId="root">
        <button type="button" onClick={() => setChild(true)}>abrir filho</button>
      </StackedModal>
      <StackedModal backLabel="Voltar" open={child} onClose={() => setChild(false)} navigationTitle="Balança" modalId="child">
        <button type="button" onClick={() => setGrand(true)}>abrir neto</button>
      </StackedModal>
      <StackedModal backLabel="Voltar" open={grand} onClose={() => setGrand(false)} navigationTitle="Calibrar" modalId="grand">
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

    const backButtons = screen.getAllByRole("button", { name: "Voltar" });
    fireEvent.click(backButtons[backButtons.length - 1]);
    await waitFor(() => {
      expect(screen.queryByText("neto")).not.toBeInTheDocument();
    });
    // The root is drawn again behind the second panel.
    expect(await screen.findByRole("heading", { name: "Aparelhos", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Balança", hidden: true })).toBeInTheDocument();
  });
});
