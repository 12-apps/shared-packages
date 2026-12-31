import { describe, expect, it } from 'vitest';

import { createTheme } from '../../mui/styles';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../color';
import { controlRole } from '../control-role';
import { controlWord } from '../control-word';
import { paintedBy } from '../page-around';
import { switchColours, type SwitchRequest, type SwitchState } from '../switch-paint';
import { createUiTheme } from '../theme';

/**
 * EVERY WORD AND ICON ON A SWITCH'S TRACK READS AT THE NUMBER THE THEME DECLARES (FUT-8235), off and on, on both
 * renderers; one that is disabled keeps the disabled ink (FUT-9516). The grounds are laid here, never asked of the library.
 */

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const FLAT = { offThumb: '#f5f5f5' };
const LOOKS: Omit<SwitchRequest, 'color' | 'role'>[] = [
  { look: 'default' },
  { look: 'ios' },
  { look: 'android' },
  { look: 'default', glass: true },
  { look: 'default', gradient: true },
  { look: 'default', flat: FLAT },
  { look: 'default', glass: true, flat: FLAT },
  { look: 'default', gradient: true, flat: FLAT },
];
const BRANDS = { default: undefined, pale: '#FDE68A', dark: '#1E3A8A' } as const;
const CONTRASTS = [undefined, 4.5, 7] as const;
const TOLERANCE = 0.03;

const over = (under: string, layer: string): string => {
  const [r, g, b, a = 1] = decomposeColor(layer).values;
  return blend(under, `rgb(${r}, ${g}, ${b})`, a);
};
const ratios = (ink: string, grounds: readonly string[]): number[] => grounds.map((ground) => getContrastRatio(over(ground, ink), ground));
const best = (grounds: readonly string[]): number => Math.max(...['#000000', '#ffffff'].map((ink) => Math.min(...ratios(ink, grounds))));
const laid = ({ track, sweep = [track] }: Pick<SwitchState, 'track' | 'sweep'>, around: readonly string[]): string[] => around.flatMap((under) => sweep.map((stop) => over(under, stop)));

const cases = (['light', 'dark'] as const).flatMap((mode) =>
  Object.entries(BRANDS).flatMap(([brand, primary]) => CONTRASTS.map((contrast) => [mode, brand, contrast ?? 'default', { mode, primary, contrast }] as const)),
);

describe.each(cases)('a switch, %s, %s brand, contrast %s', (_mode, _brand, _name, { mode, primary, contrast }) => {
  const ui = createUiTheme({ mode, ...(primary && { palette: { primary: { main: primary } } }), ...(contrast && { contrast: { text: contrast } }) });
  const onPage = createTheme(muiThemeOptionsFrom(ui));
  const { background, success } = onPage.palette;
  const text = contrast ?? 4.5;

  it.each([
    ['the page', onPage, [background.default, background.paper]],
    ['a filled box', paintedBy(onPage, { own: [success.main] }), [success.main]],
  ] as const)('reads on %s', (_where, theme, around) => {
    const low: string[] = [];
    const reads = (name: string, ink: string, grounds: readonly string[], min: number): void => {
      const least = Math.min(...ratios(ink, grounds));
      if (least < Math.min(min, best(grounds)) - TOLERANCE) low.push(`${name}: ${least.toFixed(2)}`);
    };
    for (const color of COLORS) {
      for (const look of LOOKS) {
        const { rest, checked } = switchColours(theme, { ...controlRole(theme, color), ...look });
        const name = `${color} ${JSON.stringify(look)}`;
        reads(`${name} off`, rest.ink, laid(rest, around), text);
        reads(`${name} on`, checked.ink, laid(checked, around), text);
        for (const state of [rest, checked]) reads(`${name} disabled`, state.off.ink, laid(state.off, around), 2.75);
      }
    }
    for (const word of ['primary', 'secondary', 'error'] as const) reads(word, controlWord(theme, word), around, text);
    expect(low).toEqual([]);
  });

  it('paints a brand as it was typed', () => {
    const { role } = controlRole(onPage, 'primary');
    expect(switchColours(onPage, { color: 'primary', role, look: 'default' }).checked.track).toBe(role.main);
  });
});
