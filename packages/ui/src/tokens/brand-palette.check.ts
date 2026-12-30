import { BODY_INK, DISC_OPACITY, MARK_MARGIN, PROMO_OPACITY, TEXT_MARGIN } from './brand-palette.constants';
import { raisedPaper } from './brand-palette.ground';
import { overPhotos } from './brand-palette.roles';
import type { BelowDeclared, BrandPalette } from './brand-palette.types';
import { exactLuminance, isReadable, ratioOf, rgbValues } from './color';
import type { UiContrast } from './contrast.core';
import { inkOn } from './hold-contrast';

/**
 * EVERY PAIR A PALETTE STATES, AND THE NUMBER EACH IS HELD AT: one list, read by the solver for its `belowDeclared` and
 * by `checkThemeDefinition` for a host's theme. A pair with a colour the palette does not state is not asked.
 */

/** What a kind of ink is held at. */
const HELD_AT = {
  brand: ({ brand }: UiContrast) => brand,
  text: ({ text }: UiContrast) => text,
  body: ({ text }: UiContrast) => Math.max(BODY_INK, text),
  muted: ({ text }: UiContrast) => text + TEXT_MARGIN,
  mark: ({ nonText }: UiContrast) => nonText,
  control: ({ nonText }: UiContrast) => nonText + MARK_MARGIN,
} as const;

type Kind = keyof typeof HELD_AT;
/** An ink, what it is, and the grounds it stands on, each by its path in the palette. */
type Stated = readonly [ink: string, kind: Kind, grounds: readonly string[]];

/** The card's paper as MUI lightens it by night. */
const RAISED = 'background.paper raised';
const PLAIN = ['background.default', 'background.paper', RAISED];
const OVER_PHOTOS = [' over black', ' over white'];
const photosUnder = (path: string): string[] => OVER_PHOTOS.map((photo) => path + photo);
const fillsOf = (role: string): string[] => ['main', 'dark', 'light', 'hover'].map((shade) => `${role}.${shade}`);
const greys = (stops: readonly number[]): string[] => stops.map((stop) => `grey.${stop}`);

const brandPairs = (role: string, wordsOn: readonly string[]): Stated[] => [
  [`${role}.contrastText`, 'brand', fillsOf(role)],
  [`${role}.text`, 'text', [...PLAIN, ...wordsOn]],
  [`${role}.mark`, 'mark', PLAIN],
  [`${role}.selectedText`, 'text', ['action.selected', 'action.hover']],
  [`${role}.selectedMark`, 'mark', ['action.selected', 'action.hover']],
  [`${role}.washInk`, 'text', [`${role}.wash`]],
];

const statusPairs = (role: string): Stated[] => [
  [`${role}.contrastText`, 'text', fillsOf(role)],
  [`${role}.text`, 'text', [...PLAIN, `${role}.ground`]],
  [`${role}.border`, 'mark', PLAIN],
];

const tintPairs = (tint: string): Stated[] => [
  [`${tint}.text`, 'muted', [`${tint}.ground`]],
  [`${tint}.muted`, 'muted', [`${tint}.ground`]],
  [`${tint}.mark`, 'mark', [`${tint}.ground`]],
];

const BANNER = 'secondary.bannerWash';

const PAIRS: readonly Stated[] = /* @__PURE__ */ [
  ...brandPairs('primary', []),
  ...brandPairs('secondary', [BANNER]),
  ...['success', 'warning', 'error', 'info'].flatMap(statusPairs),
  ['text.primary', 'body', [...PLAIN, 'action.hover', BANNER]],
  ['text.secondary', 'muted', [...PLAIN, 'action.hover', BANNER, 'action.selected', 'action.focus']],
  ['text.disabled', 'control', PLAIN],
  ['border', 'control', PLAIN],
  ['focus', 'mark', PLAIN],
  ['favourite', 'mark', [...PLAIN, 'favouriteWash', ...photosUnder('background.paper')]],
  ['selectedPillBorder', 'mark', ['primary.main']],
  ['promo.ink', 'text', ['promo.fill', ...photosUnder('promo.fill')]],
  ...tintPairs('band'),
  ...tintPairs('shelf'),
  ['common.black', 'text', greys([50, 100, 200, 300, 400])],
  ['common.white', 'text', greys([600, 700, 800, 900])],
];

/** Every colour of `palette` by its path, the two that are painted see-through over a photograph as they show there, and a dark card's raised paper. */
function coloursOf(palette: object): Map<string, string> {
  const colours = new Map<string, string>();
  const read = (value: unknown, path: string): void => {
    if (typeof value === 'string') colours.set(path, value);
    else if (typeof value === 'object' && value !== null) Object.entries(value).forEach(([key, inner]) => read(inner, path ? `${path}.${key}` : key));
  };
  read(palette, '');
  for (const [path, opacity] of [['background.paper', DISC_OPACITY], ['promo.fill', PROMO_OPACITY]] as const) {
    const fill = colours.get(path);
    if (fill) overPhotos(fill, opacity).forEach((shown, i) => colours.set(path + (OVER_PHOTOS[i] ?? ''), shown));
  }
  const paper = colours.get('background.paper');
  if (paper && colours.get('mode') === 'dark') raisedPaper('dark', paper).forEach((raised) => colours.set(RAISED, raised));
  return colours;
}

/** What `ink` reads on `ground` as it shows over `page`, unrounded; nothing where one of them is no colour a ratio can be read from. */
const reads = (ink: string, ground: string, page: string): number => {
  if (![ink, ground].every(isReadable)) return Infinity;
  const under = inkOn(ground, page);
  return ratioOf(exactLuminance(rgbValues(inkOn(ink, under))), exactLuminance(rgbValues(under)));
};

/** The pairs of `palette` that read under what `contrast` declares for them, in the order of the list. */
export function belowDeclaredIn(palette: object, contrast: UiContrast): BelowDeclared[] {
  const colours = coloursOf(palette);
  const page = colours.get('background.paper') ?? '';
  return PAIRS.flatMap(([role, kind, grounds]) => {
    const ink = colours.get(role);
    if (ink === undefined) return [];
    const declared = HELD_AT[kind](contrast);
    return grounds.flatMap((ground) => {
      const fill = colours.get(ground);
      const ratio = fill === undefined ? Infinity : reads(ink, fill, page);
      return ratio < declared ? [{ role, ground, ratio, declared }] : [];
    });
  });
}

const STATUSES = ['success', 'warning', 'error', 'info'] as const;

/** `palette` with each status' own colour named as the word it also is. */
export const wordsNamed = (palette: Omit<BrandPalette, 'uiPalette' | 'belowDeclared'>): object => ({
  ...palette,
  ...Object.fromEntries(STATUSES.map((status) => [status, { ...palette[status], text: palette[status].main }])),
});
