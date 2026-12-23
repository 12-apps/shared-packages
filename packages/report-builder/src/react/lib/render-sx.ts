/**
 * The rendering's own boxes — the figures' numerals and the chart's container —
 * kept beside `report-render.tsx` so that file holds what a rendering IS.
 */

/**
 * Every figure a report rendering draws, in tabular figures.
 *
 * Nothing set `font-variant-numeric` anywhere, so a column of currency lined up
 * only because Roboto happens to ship uniform digit advances — a font swap in a
 * host's theme would have shredded it silently. It is declared once, on each
 * rendering's outermost box, and inherits into table cells, the KPI tile and
 * (SVG text inherits it too) the axis ticks.
 */
export const TABULAR_FIGURES = { fontVariantNumeric: "tabular-nums" } as const;

/**
 * The chart's own box, and the three things it corrects in the chart library.
 *
 * **No shadow on a static card** (`visual-pass.md` §Depth). `SpecChart` renders
 * onto a MUI `Paper`, which arrives with elevation 1 — so a shadowed card sat
 * inside the bordered block card that already frames it. Shadows belong to
 * floating layers: menus, sheets, drag ghosts.
 *
 * **A large fill is never the accent at full strength.** A bar is ~150px of
 * solid `#6366f1` across a card, which dominates every other element on the
 * page including the controls that actually do something. Dropping the fill
 * short of opaque is the cheapest way to put it back behind the text, and it
 * costs the series nothing: the stroke and the legend swatch stay the accent.
 */
export const CHART_BOX_SX = {
  ...TABULAR_FIGURES,
  // The radius itself comes from the page's surface, which rounds every
  // container to one value; importing it here would close a cycle back through
  // `report-grid`, which renders this file.
  "& .MuiPaper-root": { boxShadow: "none", backgroundImage: "none" },
  // No second padding either: the block card already pads its content, and the
  // chart's own 16px on each side came straight out of the plot on a phone.
  // The CHART's paper only (`>`): the hover tooltip is a Paper drawn inside
  // the chart too, and it keeps its padding around the amount it shows.
  "& > .MuiPaper-root": { padding: 0 },
  "& .recharts-bar-rectangle path, & .recharts-rectangle, & path.recharts-sector": {
    fillOpacity: 0.82,
  },
} as const;

/**
 * A pie keeps its radius while its legend takes the plot's height, so a long
 * name must not take a line of its own: each entry holds at most half the row
 * (less half the gap), its name cut with an ellipsis. Six slices then fit three
 * close lines, and the full name is in the tooltip and the table view.
 */
const PIE_BOX_SX = {
  ...CHART_BOX_SX,
  "& .recharts-legend-wrapper > div": { rowGap: "4px" },
  "& .recharts-legend-wrapper > div > div": { minWidth: 0, maxWidth: "calc(50% - 8px)" },
  "& .recharts-legend-wrapper .MuiTypography-root": {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
} as const;

/**
 * In the lowest tier even three lines would be written ON the slices. Below this
 * the legend is not drawn: the plot needs 200px, three legend lines need 76px,
 * and the rest keeps the two apart.
 */
const PIE_LEGEND_MIN_PX = 290;

const HEIGHTED_PIE_BOX_SX = {
  ...PIE_BOX_SX,
  // The box measured is the plot's own, which only a block with a chosen height
  // gives a definite size to. On screen only: a size container takes no height
  // from its content, so on paper it collapses and the report prints empty.
  "@media screen": {
    "& .recharts-responsive-container": { containerType: "size" },
  },
  [`@container (max-height: ${PIE_LEGEND_MIN_PX - 1}px)`]: {
    "& .recharts-legend-wrapper": { display: "none" },
  },
  // Paper cannot ask how tall the plot is, and a low one would print the names
  // on the slices.
  "@media print": {
    "& .recharts-legend-wrapper": { display: "none" },
  },
} as const;

type ChartBoxSx = typeof CHART_BOX_SX | typeof PIE_BOX_SX | typeof HEIGHTED_PIE_BOX_SX;

/** The box of one chart: {@link CHART_BOX_SX}, and the legend rules of a pie, with a chosen height or not. */
export function chartBoxSx(chartType: string, fill: boolean): ChartBoxSx {
  if (chartType !== "pie" && chartType !== "donut") return CHART_BOX_SX;
  return fill ? HEIGHTED_PIE_BOX_SX : PIE_BOX_SX;
}
