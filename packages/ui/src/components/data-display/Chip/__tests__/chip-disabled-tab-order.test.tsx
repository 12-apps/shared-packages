/**
 * A disabled chip is not a tab stop, whatever it would do when enabled
 * (FUT-9636). MUI makes an `onDelete` root a button whether or not it is
 * disabled, so a disabled deletable chip took Tab and, drawing no focus ring,
 * showed nothing.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { afterEach, describe, expect, it } from "vitest";

import { Chip } from "../Chip";
import type { ChipProps } from "../Chip.types";

const theme = createTheme();

afterEach(cleanup);

/** The chip's root, rendered with `props`. */
function root(props: Partial<ChipProps>): HTMLElement {
  render(
    <ThemeProvider theme={theme}>
      <Chip label="Drika" dataTestId="chip" {...props} />
    </ThemeProvider>,
  );
  return screen.getByTestId("chip");
}

/** Whether Tab reaches the element: a `div` with no `tabindex` reads -1. */
const takesTab = (element: HTMLElement): boolean => element.tabIndex >= 0;

const act = (): void => undefined;

describe("Chip tab order when disabled", () => {
  it("takes a disabled chip that only deletes out of the tab order", async () => {
    const chip = root({ deletable: true, onDelete: act, disabled: true });
    await waitFor(() => expect(chip.getAttribute("tabindex")).toBe("-1"));
    expect(takesTab(chip)).toBe(false);
    expect(takesTab(screen.getByTestId("chip-delete"))).toBe(false);
  });

  it.each([
    ["plain", {}],
    ["clickable", { onClick: act }],
    ["selectable", { selectable: true }],
    ["clickable and deletable", { onClick: act, deletable: true, onDelete: act }],
    ["selectable and deletable", { selectable: true, deletable: true, onDelete: act }],
    ["deletable with no onDelete", { deletable: true }],
  ] as [string, Partial<ChipProps>][])("keeps a disabled %s chip out of the tab order", (_kind, props) => {
    expect(takesTab(root({ ...props, disabled: true }))).toBe(false);
  });

  it.each([
    ["clickable", { onClick: act }],
    ["selectable", { selectable: true }],
    ["deletable", { deletable: true, onDelete: act }],
  ] as [string, Partial<ChipProps>][])("leaves an enabled %s chip a tab stop", async (_kind, props) => {
    const chip = root(props);
    await waitFor(() => expect(chip.getAttribute("tabindex")).toBe("0"));
  });

  it("leaves an enabled chip that does not act out of the tab order", () => {
    expect(takesTab(root({}))).toBe(false);
  });
});
