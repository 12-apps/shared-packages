/**
 * Only a panel above the root goes back. Once a child opens, the stack's depth
 * is two for every panel; read from the depth alone, the receding root drew a
 * Back arrow with nowhere to go back to (FUT-6992).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StackedModal, StackedModalProvider } from "../index";

afterEach(cleanup);

describe("StackedModal's way back", () => {
  it("gives the child a Back arrow and leaves the receding root its ✕", () => {
    render(
      <StackedModalProvider>
        <StackedModal backLabel="Voltar" open keepMounted onClose={() => undefined} navigationTitle="Aparelhos" modalId="root" dataTestId="root">
          <p>root</p>
        </StackedModal>
        <StackedModal backLabel="Voltar" open onClose={() => undefined} navigationTitle="Balança" modalId="child" dataTestId="child">
          <p>child</p>
        </StackedModal>
      </StackedModalProvider>,
    );
    expect(screen.getByTestId("child-back-button")).toBeInTheDocument();
    expect(screen.queryByTestId("root-back-button")).toBeNull();
    expect(screen.getByTestId("root-close-button")).toBeInTheDocument();
  });
});
