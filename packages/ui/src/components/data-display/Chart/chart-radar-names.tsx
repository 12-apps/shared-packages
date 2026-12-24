import React from 'react';
import { PolarAngleAxis, PolarRadiusAxis, RadarChart, useChartWidth, usePlotArea } from 'recharts';

import { RADAR } from './Chart.metrics';
import type { ChartRenderContext } from './chart-context';
import { radarFit, rowAngles, tickStep } from './chart-polar';
import { cutWords, faceOf, ROUNDING, widthOf } from './chart-words';

/** What the names ask of the radar: a smaller circle, and the few that not even half of it leaves whole. */
interface Fit {
  outer?: number;
  /** Every which value of its axis has room to be written on the smaller one. */
  every: number;
  cut: Record<string, string>;
}

/** Draws nothing: it measures the names in the type of the axis, and tells the radar around it what they need. */
function NameRoom({ ctx, onFit }: { ctx: ChartRenderContext; onFit: (next: (last: Fit) => Fit) => void }): React.ReactElement {
  const width = useChartWidth() ?? 0;
  const plot = usePlotArea();
  const mark = React.useRef<SVGGElement>(null);
  const [, measureAgain] = React.useReducer((times: number) => times + 1, 0);
  // After every render, before it is seen. The names do not depend on the circle, so this settles in one pass.
  React.useLayoutEffect(() => {
    if (!mark.current || !plot) return;
    const face = faceOf(mark.current);
    const measure = (name: string): number => widthOf(name, face) + ROUNDING;
    // Two rows of one name share a spoke here, and a row with none has no spoke.
    const names = [...new Set(ctx.props.data.map((row) => row[ctx.props.xAxisKey ?? 'name']).filter((name) => name != null))].map(String);
    const wanted = (RADAR.share * Math.min(plot.width, plot.height)) / 2;
    const { outer, rooms } = radarFit(wanted, width, names, rowAngles(names), measure);
    const cut = rooms.filter(({ name, room }) => measure(name) > room + ROUNDING).map(({ name, room }) => [name, cutWords(name, room, measure)]);
    const isSmaller = outer < wanted;
    const every = isSmaller ? tickStep(outer, RADAR.valueTicks, parseFloat(face.type)) : 1;
    const next: Fit = { outer: isSmaller ? outer : undefined, every, cut: Object.fromEntries(cut) };
    onFit((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  });
  // A web font that arrives makes the names another width with no render.
  React.useEffect(() => {
    document.fonts?.addEventListener('loadingdone', measureAgain);
    return () => document.fonts?.removeEventListener('loadingdone', measureAgain);
  }, []);
  return <g ref={mark} style={ctx.axisStyle} />;
}

/** A radar whose circle gives way to the names beside it, as far as half its size. */
export function NamedRadar({ ctx, children }: { ctx: ChartRenderContext; children: React.ReactNode }): React.ReactElement {
  const [{ outer, every, cut }, setFit] = React.useState<Fit>({ every: 1, cut: {} });
  return (
    <RadarChart {...ctx.commonProps} outerRadius={outer}>
      {/* The axis's style carries the text's fill, and its outline is a closed shape. */}
      <PolarAngleAxis
        dataKey={ctx.props.xAxisKey ?? 'name'}
        style={ctx.axisStyle}
        axisLine={{ style: { fill: 'none' } }}
        tickFormatter={(name: unknown) => (Object.hasOwn(cut, String(name)) ? cut[String(name)]! : String(name))}
      />
      <PolarRadiusAxis style={ctx.axisStyle} tickFormatter={(value: unknown, index: number) => (index % every === 0 ? String(value) : '')} />
      {children}
      <NameRoom ctx={ctx} onFit={setFit} />
    </RadarChart>
  );
}
