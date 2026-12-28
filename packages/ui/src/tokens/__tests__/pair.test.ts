import { describe, expect, it } from 'vitest';

import { blend, decomposeColor } from '../color';
import { type UiContrastOptions } from '../contrast.core';
import { pageGrounds } from '../hold-contrast';
import { DARK_TEXT_PRIMARY } from '../ink-over';
import { heldSolid, heldStops } from '../pair';
import { solidRole } from '../palette-role';
import type { UiThemeMode } from '../theme';
import { heldTheme } from './held-theme';
import { exactSeen } from './measure';

const MODES: UiThemeMode[] = ['light', 'dark'];
const SEEDS = {
  pale: ['#FDE68A', '#7ED957', '#F2C14E', '#64A1AE', '#ffffff'],
  mid: ['#6366F1', '#808080', '#ED6C02', '#0E9F6E', '#EC4899'],
  dark: ['#112233', '#1565C0', '#5B0E2D', '#000000'],
};
const TEXTS = [1, 2, 3, 4.5, 7, 12, 21, 111];
const NON_TEXTS = [1, 3, 4.5];
/** What a declared number asks for: 21 is black on white, and nothing reads higher. */
const asked = (value: number): number => Math.min(value, 21);
const near = 0.001;

const typed = (main: string) => ({ main, dark: `rgb(${decomposeColor(main).values.map((value) => Math.trunc(value * 0.7)).join(', ')})`, contrastText: '#fff' });

const hold = (role: ReturnType<typeof typed>, grounds: string[], contrast: UiContrastOptions) => {
  const { text, nonText } = heldTheme({ contrast }).contrast;
  return heldSolid(role, grounds, { text, nonText });
};

describe('a solid holds the two numbers the theme declares (FUT-8028)', () => {
  for (const mode of MODES) {
    const grounds = pageGrounds(heldTheme({ mode }));
    for (const [kind, seeds] of Object.entries(SEEDS)) {
      it.each(TEXTS.flatMap((text) => NON_TEXTS.map((nonText) => ({ text, nonText }))))(`${kind} on the ${mode} page at $text and $nonText`, ({ text, nonText }) => {
        for (const seed of seeds) {
          const { main, contrastText, hover } = hold(typed(seed), grounds, { text, nonText });
          for (const [state, fill] of Object.entries({ rest: main, hover })) {
            expect(exactSeen(contrastText, fill), `${seed} ${state}: ${contrastText} on ${fill}`).toBeGreaterThanOrEqual(asked(text) - near);
            for (const ground of grounds) expect(exactSeen(fill, ground), `${seed} ${state}: ${fill} on ${ground}`).toBeGreaterThanOrEqual(nonText - near);
          }
        }
      });
    }
  }

  it('paints a pair as typed when it holds both', () => {
    expect(heldSolid({ main: '#1565C0', dark: '#0D47A1', contrastText: '#fff' }, ['#fff'], { text: 4.5, nonText: 3 })).toEqual({ main: '#1565C0', contrastText: '#fff', hover: '#0D47A1' });
  });

  it('leaves a pale brand alone where the theme asks nothing of a boundary', () => {
    expect(heldSolid({ main: '#FDE68A', dark: '#FCD34D', contrastText: DARK_TEXT_PRIMARY }, ['#fff'], { text: 4.5, nonText: 1 })).toEqual({ main: '#FDE68A', contrastText: DARK_TEXT_PRIMARY, hover: '#FCD34D' });
  });

  it('holds the stops of a gradient under one ink', () => {
    const { ink, fills } = heldStops(['#FDE68A', '#1565C0'], '#fff', ['#fff', '#fafafa'], { text: 7, nonText: 3 });
    for (const fill of fills) {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(7 - near);
      expect(exactSeen(fill, '#fafafa')).toBeGreaterThanOrEqual(3 - near);
    }
  });

  it('gives the text its number first where no shade holds both', () => {
    const grounds = ['#000', '#fff', '#777'];
    const { main, contrastText, hover } = heldSolid(typed('#6366F1'), grounds, { text: 7, nonText: 4.5 });
    for (const fill of [main, hover]) expect(exactSeen(contrastText, fill)).toBeGreaterThanOrEqual(7 - near);
  });

  it('steps a derived hover from the rest fill, so it keeps the hue', () => {
    const navy = heldTheme({ mode: 'dark', contrast: { text: 4.5 }, palette: { primary: '#1E3A8A' } });
    const { main, hover } = solidRole(navy, navy.palette.primary);
    const spread = (color: string) => { const { values } = decomposeColor(color); return (values[2] ?? 0) - (values[0] ?? 0); };
    expect(hover).not.toBe(main);
    expect(spread(main)).toBeGreaterThan(50);
    expect(spread(hover)).toBeGreaterThan(spread(main) * 0.85);
  });

  it('returns a colour it cannot read as typed', () => {
    const role = { main: 'var(--brand)', dark: 'var(--brand-dark)', contrastText: '#fff' };
    expect(heldSolid(role, ['#fff'], { text: 4.5, nonText: 3 })).toEqual({ main: 'var(--brand)', contrastText: '#fff', hover: 'var(--brand-dark)' });
  });

  it('measures over a blended ground too', () => {
    const ground = blend('#fff', '#6366F1', 0.5);
    const { main } = heldSolid(typed('#6366F1'), [ground], { text: 4.5, nonText: 3 });
    expect(exactSeen(main, ground)).toBeGreaterThanOrEqual(3 - near);
  });
});
