/**
 * A subtitle that is one very long word (a table's or a store's name) breaks
 * inside the dialog instead of running past its edge (FUT-9826).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { Dialog, DialogContent, DialogHeader } from "../index";

afterEach(cleanup);

const NAME = "W".repeat(60);

it("breaks a long word in the dialog's description", () => {
  render(
    <Dialog open title="Review" description={NAME}>
      <DialogContent>body</DialogContent>
    </Dialog>,
  );

  expect(getComputedStyle(screen.getByText(NAME)).overflowWrap).toBe("anywhere");
});

it("breaks it in a header of its own, and leaves the title as it was", () => {
  render(<DialogHeader title="Review" subtitle={NAME} />);

  expect(getComputedStyle(screen.getByText(NAME)).overflowWrap).toBe("anywhere");
  expect(getComputedStyle(screen.getByText("Review")).overflowWrap).not.toBe("anywhere");
});
