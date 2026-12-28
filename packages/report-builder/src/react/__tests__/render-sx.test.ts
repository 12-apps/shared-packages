import { describe, expect, it } from "vitest";

import { CHART_BOX_SX, chartBoxSx } from "../lib/render-sx";

/**
 * The chart's own 16px padding came out of the plot on a phone, so the chart
 * box removes it (FUT-3167) — but the hover tooltip is a Paper drawn inside the
 * chart as well, and it must keep the padding around the amount it shows.
 */
describe("CHART_BOX_SX — padding", () => {
  it("removes the padding from the chart's own paper only", () => {
    expect(CHART_BOX_SX["& > .MuiPaper-root"]).toEqual({ padding: 0 });
  });

  it("leaves every nested paper, the tooltip included, its padding", () => {
    expect(CHART_BOX_SX["& .MuiPaper-root"]).not.toHaveProperty("padding");
  });
});

describe("chartBoxSx: the legend of a pie in a low block", () => {
  /** Whether the legend is drawn over a plot this tall, by the one height rule in the styles. */
  const legendAt = (type: string, plotPx: number): boolean => {
    const rules = Object.entries(chartBoxSx(type, true)).filter(([key]) => key.startsWith("@container"));
    return !rules.some(([key, rule]) => {
      const limit = Number(/^@container \(max-height: (\d+)px\)$/.exec(key)?.[1]);
      expect(rule).toEqual({ "& .recharts-legend-wrapper": { display: "none" } });
      return plotPx <= limit;
    });
  };

  it.each(["pie", "donut"])("hides the legend of a %s under 290px and draws it from 290px", (type) => {
    expect(legendAt(type, 289)).toBe(false);
    expect(legendAt(type, 290)).toBe(true);
  });

  it("measures the plot's own box, and keeps every other rule", () => {
    expect(chartBoxSx("donut", true)).toMatchObject({
      ...CHART_BOX_SX,
      "@media screen": { "& .recharts-responsive-container": { containerType: "size" } },
    });
  });

  it.each(["pie", "donut"])("prints a %s with a chosen height as before: never an empty page, and without its legend", (type) => {
    const { "@media screen": screenOnly, ...elsewhere } = chartBoxSx(type, true) as Record<string, unknown>;
    expect(screenOnly).toBeDefined();
    expect(JSON.stringify(elsewhere)).not.toContain("containerType");
    expect(elsewhere["@media print"]).toEqual({ "& .recharts-legend-wrapper": { display: "none" } });
    expect(chartBoxSx(type, false)).not.toHaveProperty("@media print");
  });

  it.each(["pie", "donut"])("keeps two names of a %s on each legend line, whatever its height", (type) => {
    for (const fill of [true, false]) {
      expect(chartBoxSx(type, fill)).toMatchObject({
        "& .recharts-legend-wrapper > div": { rowGap: "4px" },
        "& .recharts-legend-wrapper > div > div": { minWidth: 0, maxWidth: "calc(50% - 8px)" },
        "& .recharts-legend-wrapper .MuiTypography-root": {
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        },
      });
    }
  });

  it("draws the legend of a pie with no chosen height, and leaves every other chart as it was", () => {
    expect(Object.keys(chartBoxSx("donut", false)).filter((key) => key.startsWith("@container"))).toEqual([]);
    expect(chartBoxSx("bar", true)).toBe(CHART_BOX_SX);
    expect(chartBoxSx("line", false)).toBe(CHART_BOX_SX);
  });
});
