/**
 * The web delete control is a named button with a 40px hit area (FUT-6468):
 * a bare svg had no accessible name, and a 16px glyph was the whole target.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Chip } from "../Chip";

const theme = createTheme();

afterEach(cleanup);

function deletable(props: { deleteLabel?: string; size?: "sm" | "md"; disabled?: boolean } = {}) {
  const onDelete = vi.fn();
  render(
    <ThemeProvider theme={theme}>
      <Chip label="Drika" deletable onDelete={onDelete} dataTestId="nick" {...props} />
    </ThemeProvider>,
  );
  return onDelete;
}

describe("Chip delete control on the web", () => {
  it("is a button named by deleteLabel that deletes on click", () => {
    const onDelete = deletable({ deleteLabel: "Remover Drika" });
    const button = screen.getByRole("button", { name: "Remover Drika" });
    expect(button).toBe(screen.getByTestId("nick-delete"));
    fireEvent.click(button);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("falls back to the library's delete label", () => {
    deletable();
    expect(screen.getByRole("button", { name: "delete" })).toBeTruthy();
  });

  it("centres a 40px hit area on the glyph", () => {
    deletable({ size: "sm" });
    // jsdom does not compute pseudo-elements, so the emitted rule is what is asserted.
    const rules = Array.from(document.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n");
    expect(rules).toMatch(/MuiChip-deleteIcon\[role="button"\]::before\{[^}]*width:2\.5rem;height:2\.5rem/);
  });

  it("keeps the glyph centred when a host grows the control", () => {
    deletable();
    const rules = Array.from(document.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n");
    const rule = /MuiChip-deleteIcon\[role="button"\]\{([^}]*)\}/.exec(rules)?.[1] ?? "";
    expect(rule).toMatch(/(^|;)align-items:center/);
    expect(rule).toMatch(/(^|;)justify-content:center/);
  });
  it("is a tab stop that Enter and Space delete, without a click on the chip", async () => {
    const onClick = vi.fn();
    const onDelete = vi.fn();
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Drika" deletable onDelete={onDelete} onClick={onClick} deleteLabel="Remover Drika" />
      </ThemeProvider>,
    );
    const button = screen.getByRole("button", { name: "Remover Drika" });
    await waitFor(() => expect(button.getAttribute("tabindex")).toBe("0"));
    fireEvent.keyDown(button, { key: "Enter" });
    fireEvent.keyDown(button, { key: " " });
    expect(onDelete).toHaveBeenCalledTimes(2);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("ignores other keys, and leaves the tab order when disabled", async () => {
    const onDelete = deletable({ deleteLabel: "Remover Drika", disabled: true });
    const button = screen.getByTestId("nick-delete");
    await waitFor(() => expect(button.getAttribute("tabindex")).toBe("-1"));
    fireEvent.keyDown(button, { key: "Enter" });
    fireEvent.keyDown(button, { key: "a" });
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("draws a two-tone focus ring on the delete control, never the glyph's grey", () => {
    deletable();
    const rules = Array.from(document.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n");
    const ring = rules.match(/MuiChip-deleteIcon\[role="button"\]:focus-visible\{([^}]*)\}/)?.[1] ?? "";
    expect(ring).toMatch(/outline-style:solid/);
    // The glyph's own grey read 1.8:1 against the chip (FUT-6468): the ring takes the ink.
    expect(ring).not.toMatch(/outline-color:currentColor/);
    expect(ring).toMatch(/outline-color:rgba\(0, 0, 0, 0\.87\)/);
    expect(ring).toMatch(/box-shadow:0 0 0 [^;]+ #fff/);
  });
});
