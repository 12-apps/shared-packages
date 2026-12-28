import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import type { UiPalette } from '../../../../tokens/theme';
import type { ToggleGroupLook, ToggleGroupTone } from '../ToggleGroup.base';
import { fieldDisabledOf, surfaceDisabledOf } from '../ToggleGroup.tones';

/** The ink of a chosen part that is off, and its ground; no `ground` where the look washes the page. */
interface OffPair {
  ink: string;
  ground?: string;
}

interface OffLook {
  look?: ToggleGroupLook;
  tone?: ToggleGroupTone;
  selection?: 'fill' | 'quiet';
}

const greyed = ({ chosenGround, chosenInk }: { chosenGround: string; chosenInk: string }): OffPair => ({
  ink: chosenInk,
  ground: chosenGround,
});

/**
 * WHAT A CHOSEN PART IS DRAWN WITH WHILE IT IS OFF, BOTH RENDERERS' (FUT-7809).
 *
 * The web's test and the native one read their own drawn part against this one
 * table, so neither can move without the other. A grouped choice keeps the look
 * it has while on, its ink included; the framed and joined looks grey both.
 */
export const OFF_LOOKS: [string, OffLook, (palette: UiPalette) => OffPair][] = [
  ['plain', {}, ({ primary }) => ({ ink: primary.contrastText, ground: primary.main })],
  ['quiet', { selection: 'quiet' }, ({ text }) => ({ ink: text.primary })],
  ['framed', { look: 'framed' }, (palette) => greyed(surfaceDisabledOf(palette))],
  ['framed and quiet', { look: 'framed', selection: 'quiet' }, (palette) => greyed(surfaceDisabledOf(palette))],
  ['segmented', { look: 'segmented' }, (palette) => greyed(surfaceDisabledOf(palette))],
  ['segmented, field tone', { look: 'segmented', tone: 'field' }, (palette) => greyed(fieldDisabledOf(palette))],
  ['fit', { look: 'fit' }, (palette) => greyed(surfaceDisabledOf(palette))],
];

/** The chosen part alone off, then the whole group. */
export const OFF_WAYS = [
  ['its part off', { options: [{ value: 'unit', label: 'Por unidade' }, { value: 'kg', label: 'Por kg', disabled: true }] }],
  ['the group off', { disabled: true, options: [{ value: 'unit', label: 'Por unidade' }, { value: 'kg', label: 'Por kg' }] }],
] as const;

/** A colour as the DOM spells it. */
export function css(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
}

/** One colour laid over an opaque one, its alpha included. */
const over = (under: string, colour: string): string => blend(under, colour, decomposeColor(colour).values[3] ?? 1);

/** The least a chosen label may clear. The default indigo under white is 4.47:1, a theme colour of FUT-8028. */
export const READABLE = 4.4;

/** How far the drawn ink clears the drawn ground, each laid over what is under it. */
export function drawnContrast(ink: string, ground: string, page: string): number {
  const under = over(page, ground);
  return getContrastRatio(over(under, ink), under);
}
