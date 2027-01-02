import type { IconGlyph } from './Icon.types';

/** How a line glyph's paths are drawn, on both renderers, beside their ink and width. */
export const ICON_LINE = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

/** The stroke width of a line glyph, in viewBox units: the one asked for or its own; none for a filled glyph. */
export const iconStrokeWidth = (glyph: IconGlyph, asked: number | undefined): number | undefined =>
  glyph.strokeWidth === undefined ? undefined : asked ?? glyph.strokeWidth;

/** The side of the box a glyph is drawn in when it names none: MUI's. */
const BOX = 24;

export const iconViewBox = ({ box = BOX }: IconGlyph): string => `0 0 ${box} ${box}`;

/** The dash that draws `share` of a circle's lap. Written in units, not `pathLength`, which react-native-svg does not read. */
const lapDash = (r: number, share: number, middle: number) => {
  const lap = 2 * Math.PI * r;
  return { strokeDasharray: `${lap * share} ${lap}`, transform: `rotate(-90 ${middle} ${middle})` };
};

/** Each of a glyph's circles as the attributes both renderers' `circle` takes, beside its ink and width. */
export const iconCircles = ({ box = BOX, circles = [] }: IconGlyph) =>
  circles.map(({ r, strength, share }) => ({
    cx: box / 2,
    cy: box / 2,
    r,
    strokeOpacity: strength,
    ...(share === undefined ? {} : lapDash(r, share, box / 2)),
  }));

const THROUGH = { pointerEvents: 'none' } as const;

/** A ring lies over the control it marks, and the corners of its square box are not the control's: unnamed, it takes no press. */
export const iconPress = (glyph: IconGlyph, label: string | undefined) => (glyph.circles && !label ? THROUGH : undefined);
