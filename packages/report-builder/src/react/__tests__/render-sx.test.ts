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

  it.each(["pie", "donut"])("hides the legend of a %s under 260px and draws it from 260px", (type) => {
    expect(legendAt(type, 259)).toBe(false);
    expect(legendAt(type, 260)).toBe(true);
  });

  it("measures the plot's own box, and keeps every other rule", () => {
    expect(chartBoxSx("donut", true)).toMatchObject({
      ...CHART_BOX_SX,
      "& .recharts-responsive-container": { containerType: "size" },
    });
  });

  it("leaves a pie with no chosen height, and every other chart, as they were", () => {
    expect(chartBoxSx("donut", false)).toBe(CHART_BOX_SX);
    expect(chartBoxSx("bar", true)).toBe(CHART_BOX_SX);
  });
});
