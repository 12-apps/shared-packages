import type { ChartSpec as UiChartSpec } from '@12-apps/ui/charts';

/** The chart kinds a report can render. */
export type ReportChartType = 'line' | 'bar' | 'area' | 'pie' | 'donut';

/**
 * The chart a report renders, the same on every host (FUT-8312).
 *
 * `@12-apps/ui` types `ChartSpec` per platform: a `react-native` host resolves
 * the native one, which has no pie, donut or `centerLabel`. The render model is
 * data a server builds and sends, so it states those two itself. Every other
 * field is the library's.
 */
export interface ReportChartSpec extends Omit<UiChartSpec, 'type' | 'centerLabel'> {
  type: ReportChartType;
  centerLabel?: string | { label: string; value: string | number };
}
