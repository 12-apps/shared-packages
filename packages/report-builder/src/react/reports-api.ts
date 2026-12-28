/**
 * Relatórios data layer (FUT-133): wire types of
 * `GET /api/admin/{slug}/reports/system[/{key}]` and the react-query hooks
 * the pages read. Every run is server-authorized and tenant-scoped; the SPA
 * only decides what to render.
 */
import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import type { ReportChartSpec } from "../chart-spec";
import type { ReportRangeCopy } from "./screens-copy";
import { useTransport } from "./transport-context";

/**
 * The presets that resolve against the CLOCK, narrow → wide-ish.
 *
 * Every one of these is a complete period on its own: naming it is all the
 * server needs, so it is what a saved report may store as its opening period
 * and what a surface with no picker (the built-in dashboards) offers.
 *
 * "Wide-ish" because `month` is month-TO-DATE, so on the 3rd it is narrower
 * than `7d`. Nothing may read this list as an ordering — see `widen-range.ts`,
 * which keeps its own ladder for exactly that reason.
 */
export const REPORT_ROLLING_RANGES = ["today", "7d", "30d", "month"] as const;
export type ReportRollingRange = (typeof REPORT_ROLLING_RANGES)[number];

/**
 * Everything the period toggle offers, in the order it renders them.
 *
 * `custom` is last and is not a period: it names a window the reader supplies,
 * so its pill opens a picker instead of resolving anything. That is also why it
 * is absent from {@link REPORT_ROLLING_RANGES} rather than merely last in it —
 * a stored default of `custom` would freeze one window forever, and a built-in
 * dashboard offering the pill would send `preset=custom` with no dates and get
 * a 400 from a control that looked fine.
 */
export const REPORT_RANGES = [...REPORT_ROLLING_RANGES, "custom"] as const;
/**
 * A period a screen may hold. `week` ("Esta semana", FUT-4063) is a rolling
 * preset a BUILT-IN may offer through its `ranges`; it is kept out of
 * {@link REPORT_ROLLING_RANGES} because a saved report's stored default is
 * CHECK-constrained to those four.
 */
export type ReportRange = (typeof REPORT_RANGES)[number] | "week";

/**
 * The period labels, from the host's own words.
 *
 * A lookup rather than the constant it replaces: a preset's NAME is copy, while
 * which presets exist is this package's. `?? range` keeps an unnamed preset
 * showing its id rather than a hole nobody can trace.
 */
export function reportRangeLabel(range: ReportRange, copy: ReportRangeCopy): string {
  return copy.ranges[range] ?? range;
}

/**
 * A period as a SCREEN holds it: the preset, plus the two dates `custom` means.
 *
 * The dates have to travel with the preset everywhere the preset travels. A
 * `custom` that arrives without them is not "a custom range with defaults" —
 * the server has nothing to resolve and answers 400 — and a react-query key
 * that carries only the preset serves one custom window's rows for another,
 * which looks exactly like a period control that does nothing.
 */
export interface ReportRangeSelection {
  preset: ReportRange;
  /** `AAAA-MM-DD`, inclusive. Only read when the preset is `custom`. */
  from?: string;
  /** `AAAA-MM-DD`, inclusive. Only read when the preset is `custom`. */
  to?: string;
}

/**
 * The two shapes a caller may hold a period in, as one.
 *
 * A rolling preset is complete as a bare string and most callers still pass one
 * — so the hooks take either rather than forcing every call site through an
 * object literal that would only ever wrap a single field.
 */
export function rangeSelection(range: ReportRange | ReportRangeSelection): ReportRangeSelection {
  return typeof range === "string" ? { preset: range } : range;
}

/**
 * Whether this period can actually be run. Only `custom` can fail: it is the
 * only preset whose window lives outside the preset name, so a half-picked one
 * must hold the query back rather than send a request that 400s.
 */
export function isRunnableRange(range: ReportRangeSelection): boolean {
  return range.preset !== "custom" || (Boolean(range.from) && Boolean(range.to));
}

/** `preset=…[&from=…&to=…]` — the one place a period becomes a query string. */
export function rangeQuery(range: ReportRangeSelection): string {
  const parts = [`preset=${encodeURIComponent(range.preset)}`];
  if (range.preset === "custom" && range.from && range.to) {
    parts.push(`from=${encodeURIComponent(range.from)}`, `to=${encodeURIComponent(range.to)}`);
  }
  return parts.join("&");
}

/**
 * The period's parts as react-query key segments.
 *
 * Spread into a key rather than passed as the object, so the dates are visible
 * IN the key: two windows of the same preset are two different cached results,
 * and a key that dropped them would hand the first window's rows to the second.
 */
export function rangeQueryKey(range: ReportRangeSelection): [string, string, string] {
  return [range.preset, range.from ?? "", range.to ?? ""];
}

/** Date-bucket grains for reports that support them. */
export const REPORT_GRAINS = ["day", "week", "month"] as const;
export type ReportGrain = (typeof REPORT_GRAINS)[number];

/** The bucket labels, from the host's own words. */
export function reportGrainLabel(grain: ReportGrain, copy: ReportRangeCopy): string {
  return copy.grains[grain] ?? grain;
}

/** One built-in report, as `GET /reports/system` lists it. */
export interface SystemReportSummary {
  key: string;
  title: string;
  description: string;
  presentation: "chart" | "table";
  supportsGrain: boolean;
  /** The grains its toggle offers (FUT-4063); absent means all three. */
  grains?: ReportGrain[];
  grainLabel?: string;
  ranges?: ReportRange[];
}

type ReportRowValue = string | number | boolean | null;
export type ReportRow = Record<string, ReportRowValue>;

export interface ReportTableColumn {
  key: string;
  label: string;
  /**
   * Serializable format hint; `brl` values are integer centavos, `duration`
   * values are seconds and `percent` values a 0-1 ratio (FUT-454).
   */
  format: "brl" | "integer" | "decimal" | "text" | "duration" | "percent";
  /** The measure's declared fraction digits (FUT-4063); absent unless declared. */
  decimals?: number;
  /** A dimension's closed set, labelled (FUT-4063): cells read the label, not the stored value. */
  valueLabels?: Record<string, string>;
  /** The spec's host format key for the values, and the bucket's grain (FUT-4063). */
  bucketFormat?: string;
  grain?: ReportGrain;
}

/** One measure on a phone card line, with the host's words after it (FUT-4063). */
export interface ReportCardPart {
  measure: string;
  suffix?: string;
  /** The suffix when the value is exactly 1 (FUT-4063): " pessoa" beside " pessoas". */
  suffixOne?: string;
  /** What joins this part to the previous subtitle part (FUT-4063); default " · ". */
  joiner?: string;
  /** The part's whole text when its value is empty (FUT-4063), e.g. "sem custo". */
  emptyText?: string;
}

/** A table's opt-in phone form (FUT-4063): each row a stacked card below `md`. */
export interface ReportPhoneCards {
  layout: "cards";
  /** When the cards replace the table: below `md` (default), always, or below this block width in px. */
  below?: "md" | "always" | number;
  title?: string;
  figure?: string;
  figureCaption?: ReportCardPart;
  subtitle?: ReportCardPart[];
}

/** Rendered report: a table model or a `@12-apps/ui` chart spec, plus rows. */
/** A table presentation's row flag, as a spec carries it (FUT-4063). */
export interface ReportRowFlagWire {
  measure: string;
  above: number;
  label: string;
  whenEmpty?: { measure: string };
}

/** The heat map presentation, as a spec carries it (FUT-4063). */
/** A table presentation's phone cards, as a spec carries them (FUT-4063). */
export type ReportPhoneCardsWire = ReportPhoneCards;

export interface ReportHeatmapPresentationWire {
  kind: "heatmap";
  target: number;
  strongAbove?: number;
  strongBelow?: number;
  labels: { above: string; below: string; empty: string; unmeasured?: string };
  /** Drop the empty leading/trailing rows and/or columns (FUT-4063). */
  trimEdges?: "rows" | "columns" | "both";
}

/** A table's flagged rows (FUT-4063): the judged column, the flag's words, row indices. */
export interface ReportTableFlag {
  column: string;
  label: string;
  rows: number[];
}

/** The heat map's render model (FUT-4063), as the server ships it. */
export interface ReportHeatmapRender {
  kind: "heatmap";
  rowAxis: Array<{ key: string; label: string }>;
  columnAxis: Array<{ key: string; label: string }>;
  cells: Array<{ row: string; column: string; value: number | null; reason?: "unmeasured" }>;
  scale: { target: number; strongAbove?: number; strongBelow?: number };
  labels: { above: string; below: string; empty: string; unmeasured?: string };
  valueFormat: ReportTableColumn["format"];
  valueDecimals?: number;
  /** The long form — the dimensions, then the measure — for CSV and the table view. */
  tableColumns: ReportTableColumn[];
  rows: ReportRow[];
}

/** One thing a built-in says about its own data (FUT-4063); see the server's `ReportNote`. */
export interface ReportNoteView {
  key: string;
  text: string;
  items?: string[];
  figure?: number;
  action?: { label: string; href: string };
  /** On the phone, the note sits below its block's card (FUT-4063). */
  phone?: "below";
}

export type ReportRender =
  | {
      kind: "table";
      columns: ReportTableColumn[];
      rows: ReportRow[];
      flag?: ReportTableFlag;
      phone?: ReportPhoneCards;
    }
  | ReportHeatmapRender
  | {
      kind: "chart";
      chartSpec: ReportChartSpec;
      /**
       * The columns the same query would produce as a table — shipped by the
       * server so "Ver como tabela" and the CSV need not re-derive them from
       * the ChartSpec, which no longer carries an x-axis title to derive from.
       *
       * Optional only for a payload produced before FUT-391; the client falls
       * back to the ChartSpec derivation, which yields raw aliases.
       */
      tableColumns?: ReportTableColumn[];
      rows: ReportRow[];
      /** What the chart is drawn from when it is not `rows`: labels for codes, a folded pie. */
      chartRows?: ReportRow[];
      /** Which of `chartRows` is the pie's folded slice: its name is a word, never a value to format. */
      foldedRow?: number;
    }
  | {
      kind: "kpi";
      label: string;
      value: number | null;
      /** True when the server withheld the figure for a too-small sample. */
      suppressed?: boolean;
      format: "brl" | "percent" | "compact" | "integer" | "decimal" | "duration";
      /**
       * One figure per measure (FUT-755) — a `Número` block takes one or more.
       * The three fields above are `figures[0]` restated, so a single-measure
       * tile is the payload it always was; optional only for a response
       * produced before the field existed, which `lib/kpi-figures` rebuilds
       * the one figure from.
       */
      figures?: Array<{
        label: string;
        value: number | null;
        suppressed?: boolean;
        format: "brl" | "percent" | "compact" | "integer" | "decimal" | "duration";
        decimals?: number;
        /** Present when the presentation's target flag marks this figure (FUT-4063). */
        flag?: { label: string };
      }>;
      rows: ReportRow[];
    };

/** `GET /api/admin/{slug}/reports/system/{key}`. */
interface SystemReportResult {
  key: string;
  title: string;
  description: string;
  supportsGrain: boolean;
  grains?: ReportGrain[];
  range: { preset: string; from: string; toExclusive: string };
  grain: ReportGrain;
  render: ReportRender;
  /** What the report says about its data (FUT-4063); absent before that. */
  notes?: ReportNoteView[];
}

function adminPath(tenantSlug: string, path: string): string {
  return `/api/admin/${encodeURIComponent(tenantSlug)}${path}`;
}

/**
 * Run one built-in report. Range and grain are part of the query key, so
 * switching either re-queries while previously loaded frames stay cached.
 *
 * Read through the transport in scope, like every other call this surface
 * makes, so a failure reads in the host's words (FUT-4070) and a host's own
 * transport sees this read too. It used to call a private `fetch` that threw
 * `HTTP <status> for <path>` in English.
 */
export function useSystemReport(
  tenantSlug: string,
  reportKey: string,
  range: ReportRange,
  grain: ReportGrain,
): UseQueryResult<SystemReportResult> {
  const transport = useTransport();
  return useQuery({
    queryKey: ["admin", tenantSlug, "reports", "system", reportKey, range, grain],
    queryFn: () =>
      transport.get<SystemReportResult>(
        adminPath(
          tenantSlug,
          `/reports/system/${encodeURIComponent(reportKey)}?preset=${range}&grain=${grain}`,
        ),
      ),
    enabled: tenantSlug !== "" && reportKey !== "",
  });
}
