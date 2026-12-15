/**
 * `weight="bold"` sets the chip's label in 700 on the web; unset, the label
 * keeps the chip's own weight. The native half is `chip-weight.native.test.tsx`.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import { afterEach, describe, expect, it } from "vitest";

import { Chip } from "../Chip";

const theme = createTheme();

afterEach(cleanup);

/** The MUI label element around the chip's own label span. */
const labelOf = (testId: string): HTMLElement => {
  const label = screen.getByTestId(`${testId}-label`).parentElement;
  if (!label) throw new Error(`no label element for ${testId}`);
  return label;
};

describe("Chip weight", () => {
  it("sets the label in 700 when asked", () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Escolha a loja" weight="bold" dataTestId="step" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(labelOf("step")).fontWeight).toBe("700");
  });

  it("keeps it bold beside tapFloor, on an acting chip", () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Comparar" weight="bold" tapFloor onClick={() => undefined} dataTestId="act" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(labelOf("act")).fontWeight).toBe("700");
  });

  it("leaves the label at its own weight when not asked", () => {
    render(
      <ThemeProvider theme={theme}>
        <Chip label="Rótulo" dataTestId="plain" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(labelOf("plain")).fontWeight).not.toBe("700");
    expect(screen.getByTestId("plain")).not.toHaveAttribute("weight");
  });
});
