import React from 'react';
import { PolarAngleAxis, PolarRadiusAxis, RadarChart, Text, useChartWidth, usePlotArea, type BaseTickContentProps } from 'recharts';

import { RADAR } from './Chart.metrics';
import type { ChartRenderContext } from './chart-context';
import { radarFit, radarNames, rowAngles, tickStep, touches } from './chart-polar';
import { cutWords, faceOf, ROUNDING, widthOf, type Face } from './chart-words';

/** What the names ask of the radar: a smaller circle, and the few that not even half of it leaves whole. */
interface Fit {
  outer?: number;
  /** Every which value of its axis has room to be written on the smaller one. */
  every: number;
  cut: Record<string, string>;
  /** The type of the axis, and where each name is written about the middle of the circle: no value is written over one. */
  face?: Face;
  names: ReturnType<typeof radarNames>;
  /** The page reads right to left, where a text starts at its right end. */
  isMirrored: boolean;
}

/** Set in the type of the axis and watched for its size: long enough that another font makes it another width, as capitals or a space between words do. */
const SAMPLE = 'Hamburgefonstiv quando';

const writtenAs = (cut: Fit['cut'], name: string): string => (Object.hasOwn(cut, name) ? cut[name]! : name);

/** The end of a text that recharts means, named as the page reads: the name goes away from the circle, and the value down from its axis. */
const anchorOf = (anchor: BaseTickContentProps['textAnchor'], isMirrored: boolean): BaseTickContentProps['textAnchor'] => {
  if (!isMirrored) return anchor;
  if (anchor === 'start') return 'end';
  return anchor === 'end' ? 'start' : anchor;
};

/** What recharts gives a tick: the style of its axis too, which its type leaves out. */
type TickProps = BaseTickContentProps & { style?: React.CSSProperties };

/** How a text of an axis is set. Its direction is fixed with its end, so a page that turns with no render moves neither. */
const setAs = ({ textAnchor, style }: TickProps, isMirrored: boolean): Pick<TickProps, 'textAnchor' | 'style'> => ({
  textAnchor: anchorOf(textAnchor, isMirrored),
  style: { ...style, direction: isMirrored ? 'rtl' : 'ltr' },
});

/** Shows nothing: it measures the names in the type of the axis, and tells the radar around it what they need. */
function NameRoom({ ctx, onFit }: { ctx: ChartRenderContext; onFit: (next: (last: Fit) => Fit) => void }): React.ReactElement {
  const width = useChartWidth() ?? 0;
  const plot = usePlotArea();
  const mark = React.useRef<SVGTextElement>(null);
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
    const cut = Object.fromEntries(rooms.filter(({ name, room }) => measure(name) > room + ROUNDING).map(({ name, room }) => [name, cutWords(name, room, measure)]));
    const isSmaller = outer < wanted;
    const em = parseFloat(face.type);
    const every = isSmaller ? tickStep(outer, RADAR.valueTicks, em) : 1;
    const written = radarNames({ cx: 0, cy: 0, outer }, names.map((name) => writtenAs(cut, name)), rowAngles(names), em, measure);
    const isMirrored = getComputedStyle(mark.current).direction === 'rtl';
    const next: Fit = { outer: isSmaller ? outer : undefined, every, cut, face, names: written, isMirrored };
    onFit((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  });
  // A style that changes the font around the radar makes the names another width with no render.
  React.useEffect(() => {
    if (!mark.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measureAgain);
    observer.observe(mark.current);
    return () => observer.disconnect();
  }, []);
  // So does a web font that arrives, and it may hold only letters that the sample does not have.
  React.useEffect(() => {
    document.fonts?.addEventListener('loadingdone', measureAgain);
    return () => document.fonts?.removeEventListener('loadingdone', measureAgain);
  }, []);
  // Never `display: none`: it would have no size to watch.
  return (
    <text ref={mark} aria-hidden="true" style={{ ...ctx.axisStyle, visibility: 'hidden' }}>
      {SAMPLE}
    </text>
  );
}

/** A radar whose circle gives way to the names beside it, as far as half its size. */
export function NamedRadar({ ctx, children }: { ctx: ChartRenderContext; children: React.ReactNode }): React.ReactElement {
  const [{ outer, every, cut, face, names, isMirrored }, setFit] = React.useState<Fit>({ every: 1, cut: {}, names: [], isMirrored: false });
  /** recharts' own text of a name. A function: an object would give every name one anchor. */
  const nameTick = React.useCallback(
    (props: TickProps) => (
      <Text {...props} {...setAs(props, isMirrored)} className="recharts-polar-angle-axis-tick-value">
        {writtenAs(cut, String(props.payload.value))}
      </Text>
    ),
    [cut, isMirrored],
  );
  /** recharts' own text of a value, or nothing where the circle has no room for it or a name stands in its way. */
  const valueTick = React.useCallback(
    (props: TickProps) => {
      const text = String(props.payload.value);
      const tick = { x: props.payload.coordinate, text, length: face ? widthOf(text, face) + ROUNDING : 0 };
      if (props.index % every !== 0 || (face && names.some((name) => touches(tick, 0, name, parseFloat(face.type))))) return null;
      return (
        <Text {...props} {...setAs(props, isMirrored)} className="recharts-polar-radius-axis-tick-value">
          {text}
        </Text>
      );
    },
    [every, face, names, isMirrored],
  );
  return (
    <RadarChart {...ctx.commonProps} outerRadius={outer}>
      {/* The axis's style carries the text's fill, and its outline is a closed shape. */}
      <PolarAngleAxis
        dataKey={ctx.props.xAxisKey ?? 'name'}
        style={ctx.axisStyle}
        axisLine={{ style: { fill: 'none' } }}
        tick={nameTick}
      />
      <PolarRadiusAxis style={ctx.axisStyle} axisLine={{ stroke: ctx.ink.cursor }} tick={valueTick} />
      {children}
      <NameRoom ctx={ctx} onFit={setFit} />
    </RadarChart>
  );
}
