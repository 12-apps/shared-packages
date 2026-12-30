import React from 'react';
import { useChartHeight, usePlotArea } from 'recharts';

import { PIE, presetOf } from './Chart.metrics';
import { headerInk } from './Chart.words';
import type { ChartRenderContext } from './chart-context';
import { centreTexts } from './chart-reading.base';
import { cutWords, faceOf, ROUNDING, shareToFit, widthOf, type Face } from './chart-words';
import { uiInk } from '../../../tokens/ui-ink';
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

/** The type of one of the centre's lines, at a share of its full size. */
const lineFace = (face: Face, part: CentreText['part'], share = 1): Face => ({ ...face, weight: CENTRE_TYPE[part].fontWeight, em: CENTRE_TYPE[part].em * share });

/**
 * A donut's centre. A pair or a title that fits stands about the middle of the
 * chart. A half alone, and words the ring would cut, are stacked in the middle
 * of the hole, smaller where it is narrower than they are.
 */
function PieCentre({ ctx, parts }: { ctx: ChartRenderContext; parts: CentreText[] }): React.ReactElement {
  const plot = usePlotArea();
  const height = useChartHeight() ?? 0;
  const text = React.useRef<SVGTextElement>(null);
  /** The type of the words, and how wide each line is at its full size. */
  const [measured, setMeasured] = React.useState<{ face: Face; lengths: number[] } | null>(null);
  const [, measureAgain] = React.useReducer((times: number) => times + 1, 0);
  // After every render, before it is seen. The full size does not depend on what is drawn, so this settles in one pass.
  React.useLayoutEffect(() => {
    if (!text.current) return;
    const face = faceOf(text.current);
    const next = { face, lengths: parts.map(({ part, words }) => widthOf(words, lineFace(face, part))) };
    setMeasured((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next));
  });
  // A web font that arrives, or a style sheet that changes, makes the text another width with no render.
  React.useEffect(() => {
    if (!text.current || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measureAgain);
    observer.observe(text.current);
    return () => observer.disconnect();
  }, []);

  const radius = remPx(ctx.theme, ctx.props.innerRadius ?? 0);
  const type = remPx(ctx.theme, presetOf(ctx.props.size).fontPx);
  const middle = plot ? plot.y + plot.height / 2 : height / 2;
  const hole = { radius, shift: height / 2 - middle, type };
  const lengths = parts.map((_, i) => measured?.lengths[i] ?? 0);
  const alone = parts.length === 1 && parts[0]?.part !== 'title';
  const inPlace = !alone && parts.every((line, i) => standsInHole(line, lengths[i] ?? 0, hole));

  const room = radius * PIE.holeWidth;
  const shares = parts.map(({ part, words }) => (inPlace || !measured ? 1 : shareToFit(words, room, lineFace(measured.face, part), PIE.centreLeastShare)));
  const heights = parts.map(({ part }, i) => CENTRE_TYPE[part].em * (shares[i] ?? 1) * type * CENTRE_LINE);
  const top = middle - heights.reduce((sum, one) => sum + one, 0) / 2;
  const stacked = heights.map((one, i) => top + heights.slice(0, i).reduce((sum, before) => sum + before, 0) + one / 2);

  const ink = ctx.props.variant === 'neon' ? uiInk(ctx.theme).dataVizNeon.accent : headerInk(ctx.theme, 'primary', ctx.props);
  return (
    <text ref={text} textAnchor="middle" dominantBaseline="middle" style={{ fontSize: ctx.sizeStyles.fontSize }}>
      {parts.map(({ part, words }, i) => {
        const { em, fontWeight } = CENTRE_TYPE[part];
        const share = shares[i] ?? 1;
        const width = (line: string): number => (measured ? widthOf(line, lineFace(measured.face, part, share)) : 0);
        const isCut = !inPlace && width(words) > room + ROUNDING;
        return (
          <tspan
            key={part}
            x="50%"
            y={inPlace ? height / 2 + CENTRE_SHIFT[part] * type : stacked[i]}
            style={{ fontSize: `${em * share}em`, fontWeight, fill: part === 'label' ? headerInk(ctx.theme, 'secondary', ctx.props) : ink }}
          >
            {isCut ? cutWords(words, room, width) : words}
          </tspan>
        );
      })}
    </text>
  );
}

/** The words in a donut's hole, or nothing: a pie with no hole has none. */
export function pieCenterLabel(ctx: ChartRenderContext): React.ReactNode {
  const parts = centreTexts(ctx.props.centerLabel);
  if (parts.length === 0 || (ctx.props.innerRadius ?? 0) <= 0) return null;
  return <PieCentre ctx={ctx} parts={parts} />;
}
