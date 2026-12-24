import React from 'react';
import { useChartHeight, usePlotArea } from 'recharts';

import { PIE, presetOf } from './Chart.metrics';
import type { ChartRenderContext } from './chart-context';
import { centreTexts } from './chart-reading.base';
import { uiInk } from '../../../tokens/ink';
import { remPx } from '../../../tokens/relative';

/** Each centre line's size, over the chart's type size, and its weight. */
const CENTRE_TYPE = {
  title: { em: 1, fontWeight: 600 },
  label: { em: PIE.centreLabelEm, fontWeight: 500 },
  value: { em: PIE.centreValueEm, fontWeight: 700 },
} as const;
/** Where a centre line stands when the pair fits as it is, from the middle of the chart, over the chart's type size. */
const CENTRE_SHIFT = { title: 0, label: -0.6 * PIE.centreLabelEm, value: -0.6 * PIE.centreLabelEm + 1.4 * PIE.centreValueEm } as const;
/** How far figures and capitals reach above and below the middle of their line, over its type size: they stand on the baseline. */
const REACH = { up: 0.46, down: 0.26 } as const;
/** The blank beside a line's first and last letter, over its type size: it is in the measured length, and no slice can cut it. */
const SIDE_BLANK = 0.06;
/** A line's height over its type size, where the lines are stacked. */
const CENTRE_LINE = 1.5;

type CentreText = ReturnType<typeof centreTexts>[number];

/** Whether a line is inside the hole where the pair stands: across the hole at the edge of the line that is farther from its middle. */
function standsInHole({ part }: CentreText, length: number, hole: { radius: number; shift: number; type: number }): boolean {
  const size = CENTRE_TYPE[part].em * hole.type;
  const line = hole.shift + CENTRE_SHIFT[part] * hole.type;
  const away = Math.max(REACH.up * size - line, REACH.down * size + line);
  return length - SIDE_BLANK * size <= 2 * Math.sqrt(Math.max(0, hole.radius ** 2 - away ** 2));
}

/** The words that fit in `room`, with an ellipsis in place of the rest. `ends` is where each letter ends. */
function cutWords(words: string, ends: readonly number[], room: number, ellipsis: number): string {
  if ((ends.at(-1) ?? 0) <= room) return words;
  return `${words.slice(0, ends.filter((end) => end <= room - ellipsis).length).trimEnd()}…`;
}

/**
 * A donut's centre. A pair or a title that fits stands about the middle of the
 * chart. A half alone, and words the ring would cut, are stacked in the middle
 * of the hole, smaller where it is narrower than they are.
 */
function PieCentre({ ctx, parts, radius }: { ctx: ChartRenderContext; parts: CentreText[]; radius: number }): React.ReactElement {
  const plot = usePlotArea();
  const height = useChartHeight() ?? 0;
  const text = React.useRef<SVGTextElement>(null);
  /** For each line, where each of its letters ends at its full size. */
  const [ends, setEnds] = React.useState<number[][]>([]);
  React.useLayoutEffect(() => {
    const lines = [...(text.current?.querySelectorAll('tspan') ?? [])];
    // Only a browser that lays text out can tell.
    if (!lines.every((line) => 'getSubStringLength' in line)) return;
    setEnds(lines.map((line) => Array.from(line.textContent ?? '', (_, i) => line.getSubStringLength(0, i + 1))));
  }, []);

  const type = remPx(ctx.theme, presetOf(ctx.props.size).fontPx);
  const middle = plot ? plot.y + plot.height / 2 : height / 2;
  const hole = { radius, shift: height / 2 - middle, type };
  const lengths = parts.map((_, i) => ends[i]?.at(-1) ?? 0);
  const alone = parts.length === 1 && parts[0]?.part !== 'title';
  const inPlace = !alone && parts.every((line, i) => standsInHole(line, lengths[i] ?? 0, hole));

  const room = radius * PIE.holeWidth;
  const shares = lengths.map((length) => (inPlace || length <= room ? 1 : Math.max(room / length, PIE.centreLeastShare)));
  const heights = parts.map(({ part }, i) => CENTRE_TYPE[part].em * (shares[i] ?? 1) * type * CENTRE_LINE);
  const top = middle - heights.reduce((sum, one) => sum + one, 0) / 2;
  const stacked = heights.map((one, i) => top + heights.slice(0, i).reduce((sum, before) => sum + before, 0) + one / 2);

  const ink = ctx.props.variant === 'neon' ? uiInk(ctx.theme).dataVizNeon.accent : ctx.theme.palette.text.primary;
  return (
    <text ref={text} textAnchor="middle" dominantBaseline="middle" style={{ fontSize: ctx.sizeStyles.fontSize }}>
      {parts.map(({ part, words }, i) => {
        const { em, fontWeight } = CENTRE_TYPE[part];
        const share = shares[i] ?? 1;
        return (
          <tspan
            key={part}
            x="50%"
            y={inPlace ? height / 2 + CENTRE_SHIFT[part] * type : stacked[i]}
            style={{ fontSize: `${em * share}em`, fontWeight, fill: part === 'label' ? ctx.theme.palette.text.secondary : ink }}
          >
            {inPlace ? words : cutWords(words, ends[i] ?? [], room / share, em * type)}
          </tspan>
        );
      })}
    </text>
  );
}

/** The words in a donut's hole, or nothing: a pie with no hole has none. */
export function pieCenterLabel(ctx: ChartRenderContext): React.ReactNode {
  const radius = remPx(ctx.theme, ctx.props.innerRadius ?? 0);
  const parts = centreTexts(ctx.props.centerLabel);
  if (parts.length === 0 || radius <= 0) return null;
  // New words are measured anew, before they are seen.
  return <PieCentre key={JSON.stringify([ctx.sizeStyles.fontSize, parts])} ctx={ctx} parts={parts} radius={radius} />;
}
