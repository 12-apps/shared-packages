import { type Look, MODES, NEAR_STOPS, readingsOn, solvedThemeFor } from '../../form/Button/__tests__/Button.disabled.cases';
import type { UiTheme } from '../../../tokens/theme';

/** What the web's and the native test of a `default` panel under a pointer share (FUT-9516). */

export { type Look, MODES };
type Mode = (typeof MODES)[number];

/** The grounds that are no page: each renderer draws them with its own components. */
export const FILLS = ['primary Box', 'gradient Card'] as const;
export type Fill = (typeof FILLS)[number];
export const CELLS = MODES.flatMap((mode) => FILLS.map((fill) => ({ mode, fill })));

/** The buttons laid in the panel, by test id. */
export const BUTTONS = (['outline', 'text'] as const).flatMap((variant) => [
  { id: `on ${variant}`, variant, disabled: false },
  { id: `off ${variant}`, variant, disabled: true },
]);

export const themeOf = (mode: Mode): UiTheme => solvedThemeFor(mode, NEAR_STOPS);

/** A dark brand, whose `primary` is far from a night paper: the header's icon is drawn in it. */
export const darkBrand = (mode: Mode): UiTheme => solvedThemeFor(mode, { primary: '#24507a', secondary: '#c9862b' });

/** Every colour that may lie under the panel in `fill`. */
export const groundsOf = (fill: Fill, { palette }: UiTheme): string[] => (fill === 'primary Box' ? [palette.primary.main] : [palette.primary.main, palette.secondary.main]);

/** The labels that read under the theme's number, 4.5 on and 2.8 off, over `panel` laid on each of `grounds`. */
export const tooFaint = (looks: Record<string, Look>, panel: string, grounds: readonly string[]): string[] =>
  Object.entries(looks).flatMap(([id, { ink }]) => {
    const low = Math.min(...grounds.map((ground) => readingsOn(ink, [panel], ground).low));
    return low >= (id.startsWith('on ') ? 4.5 : 2.8) ? [] : [`${id} ${low.toFixed(2)}`];
  });

/** The header's icon, painted `ink`, where it reads under the theme's number for a mark, 3, over an opaque `panel`. */
export const tooFaintIcon = (ink: string, panel: string): string[] => {
  const { low } = readingsOn(ink, [], panel);
  return low >= 3 ? [] : [`icon ${low.toFixed(2)}`];
};
