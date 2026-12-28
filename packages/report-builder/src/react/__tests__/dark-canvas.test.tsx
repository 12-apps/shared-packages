// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Box } from "@12-apps/ui/mui/Box";
import { createTheme, ThemeProvider } from "@12-apps/ui/mui/styles";

import { BlockSpecSentence } from "../lib/block-panel-chrome";
import { canvasGround, EDITOR_SURFACE_SX, useReportSurfaceSx } from "../lib/report-surface";

/**
 * The grey ladder does not turn with the mode: `grey.100` is near-white in dark
 * too, under text the theme has turned light. So a report's title, drawn
 * straight on the canvas, could not be read there.
 */
afterEach(cleanup);

function Viewer() {
  return <Box data-testid="viewer" sx={useReportSurfaceSx()} />;
}

function grounds(mode: "light" | "dark") {
  render(
    <ThemeProvider theme={createTheme({ palette: { mode } })}>
      <Viewer />
      <Box data-testid="editor" sx={EDITOR_SURFACE_SX} />
    </ThemeProvider>,
  );
  return ["viewer", "editor"].map((id) => getComputedStyle(screen.getByTestId(id)).backgroundColor);
}

describe("the reports canvas", () => {
  it("is the page's own dark ground in dark", () => {
    expect(grounds("dark")).toEqual(["rgb(18, 18, 18)", "rgb(18, 18, 18)"]);
  });

  it("is the host's own sunken ground when it states one", () => {
    const theme = createTheme({ palette: { mode: "dark" }, uiSurfaces: { sunken: "#0E1512" } });
    expect(canvasGround(theme)).toBe("#0E1512");
  });

  it("keeps its grey in light", () => {
    expect(grounds("light")).toEqual(["rgb(245, 245, 245)", "rgb(245, 245, 245)"]);
  });

  it.each([["dark", "rgb(18, 18, 18)"], ["light", "rgb(245, 245, 245)"]] as const)("is under the editor's sentence too, in %s", (mode, ground) => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <BlockSpecSentence parts={[{ text: "soma de exemplares", strong: true }]} testId="panel" />
      </ThemeProvider>,
    );
    expect(getComputedStyle(screen.getByTestId("panel-sentence")).backgroundColor).toBe(ground);
  });
});
