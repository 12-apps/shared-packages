import { describe, expect, it } from 'vitest';

import { blend, decomposeColor, getLuminance, isReadable } from '../color';
import { type UiContrastOptions } from '../contrast.core';
import { holdContrast, inkOverWash } from '../hold-contrast';
import { ABSOLUTE_INK } from '../absolute-ink.core';
import { DARK_TEXT_PRIMARY } from '../ink-over';
import { flatGrounds } from '../page-grounds.core';
import { heldSolid, heldStops } from '../pair';
import { paletteRole, solidRole } from '../palette-role';
import type { UiThemeMode } from '../theme';
import { ANY_SEED } from './any-seed';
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
const AA_ROLE = { text: 4.5, nonText: 3 };
/** What a declared number asks for: 21 is black on white, and a number over it is no ratio, so the default holds. */
const asked = (value: number): number => (value > 21 ? AA_ROLE.text : value);
const near = 0.001;

const typed = (main: string) => ({ main, dark: `rgb(${decomposeColor(main).values.map((value) => Math.trunc(value * 0.7)).join(', ')})`, contrastText: '#fff', inkStated: false });

/** What the calculation reads of a theme, on a page and a paper of its own. */
const themeOn = (page: string, paper: string, black?: string) => ({ contrast: AA_ROLE, palette: { background: { default: page, paper }, ...(black ? { common: { black } } : {}) } });

const hold = (role: ReturnType<typeof typed>, grounds: string[], contrast: UiContrastOptions) => {
  const { text, nonText } = heldTheme({ contrast }).contrast;
  return heldSolid(role, grounds, { text, nonText });
};

describe('a solid holds the two numbers the theme declares (FUT-8028)', () => {
  for (const mode of MODES) {
    const grounds = flatGrounds(heldTheme({ mode }));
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
    expect(heldSolid({ main: '#1565C0', dark: '#0D47A1', contrastText: '#fff', inkStated: false }, ['#fff'], { text: 4.5, nonText: 3 })).toEqual({ main: '#1565C0', contrastText: '#fff', hover: '#0D47A1' });
  });

  it('leaves a pale brand alone where the theme asks nothing of a boundary', () => {
    expect(heldSolid({ main: '#FDE68A', dark: '#FCD34D', contrastText: DARK_TEXT_PRIMARY, inkStated: false }, ['#fff'], { text: 4.5, nonText: 1 })).toEqual({ main: '#FDE68A', contrastText: DARK_TEXT_PRIMARY, hover: '#FCD34D' });
  });

  it('holds the stops of a gradient under one ink', () => {
    const { ink, fills } = heldStops(['#FDE68A', '#1565C0'], { contrastText: '#fff', inkStated: false }, ['#fff', '#fafafa'], { text: 7, nonText: 3 });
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
    const role = { main: 'var(--brand)', dark: 'var(--brand-dark)', contrastText: '#fff', inkStated: false };
    expect(heldSolid(role, ['#fff'], { text: 4.5, nonText: 3 })).toEqual({ main: 'var(--brand)', contrastText: '#fff', hover: 'var(--brand-dark)' });
  });

  it('measures over a blended ground too', () => {
    const ground = blend('#fff', '#6366F1', 0.5);
    const { main } = heldSolid(typed('#6366F1'), [ground], { text: 4.5, nonText: 3 });
    expect(exactSeen(main, ground)).toBeGreaterThanOrEqual(3 - near);
  });
});

describe('what the answer hangs on', () => {
  const on = (main: string, contrastText: string, ground: string) => heldSolid({ ...typed(main), contrastText }, [ground], AA_ROLE);

  it.each([
    ['#008080', '#fff', '#0F172A'],
    ['#ffffff', DARK_TEXT_PRIMARY, '#808080'],
    ['#ffffff', DARK_TEXT_PRIMARY, '#939393'],
  ])('%s under %s on %s holds, and stays as typed however little room its hover has', (main, ink, ground) => {
    expect(on(main, ink, ground)).toMatchObject({ main, contrastText: ink });
  });

  it('an ink earlier in the order wins a shift nobody sees', () => {
    const { main, contrastText } = on('#0000ff', '#fff', '#0F172A');
    expect(contrastText).toBe('#fff');
    expect(main).toBe('rgb(70, 70, 255)');
  });

  it('room narrower than a coarse step is found', () => {
    const { main, contrastText } = heldSolid({ ...typed('#1565C0'), contrastText: '#000', inkStated: true }, ['#fff'], AA_ROLE);
    expect([main, contrastText]).toEqual(['rgb(24, 115, 219)', '#000']);
    for (const other of ['#000', '#fff']) expect(exactSeen(main, other)).toBeGreaterThanOrEqual(4.5);
  });

  it('a fill that moves reads no less on its page than it did', () => {
    const { main } = on('#0080ff', '#fff', '#fff');
    expect(exactSeen(main, '#fff')).toBeGreaterThanOrEqual(exactSeen('#0080ff', '#fff'));
  });

  it('a host\'s own black is an ink to try', () => {
    const { main, contrastText } = heldSolid(typed('#FDE68A'), ['#fff'], AA_ROLE, { black: '#1A1033' });
    expect(contrastText).toBe('rgba(26, 16, 51, 0.87)');
    expect(exactSeen(contrastText, main)).toBeGreaterThanOrEqual(4.5);
    expect(solidRole(themeOn('#fff', '#fff', '#1A1033'), typed('#FDE68A')).contrastText).toBe(contrastText);
  });
});

describe('an ink held on what is behind it', () => {
  it('turns to the other end where only a middle tone reads on both', () => {
    const held = holdContrast('#000000', ['#ffffff', '#111111'], 4, ABSOLUTE_INK);
    for (const ground of ['#ffffff', '#111111']) expect(exactSeen(held, ground)).toBeGreaterThanOrEqual(4);
  });

  it('finds the middle tone between white and black, a coarse step wide of it', () => {
    const held = holdContrast('#6366F1', ['#ffffff', '#000000'], 4.5, ABSOLUTE_INK);
    expect(held).toBe('rgb(98, 101, 241)');
    for (const ground of ['#ffffff', '#000000']) expect(exactSeen(held, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('gives back the best it saw where nothing reads', () => {
    expect(exactSeen(holdContrast('#6366F1', ['#777777'], 7, ABSOLUTE_INK), '#777777')).toBeGreaterThan(exactSeen('#000', '#777777') - 0.01);
  });

  it.each(['rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.05)', 'rgba(0, 0, 0, 0.02)'])('%s over a wash on a mid grey reads', (ink) => {
    for (const wash of ['#808080', '#6366F1', '#ffffff']) {
      const ground = blend('#808080', wash, 0.1);
      expect(exactSeen(inkOverWash(ink, wash, '#808080', 0.1, ABSOLUTE_INK, 4.5), ground), wash).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('a hover stays on its side of the page', () => {
  const page = '#94a3b8';
  const isDarker = (color: string): boolean => getLuminance(color) < getLuminance(page);

  it('a navy under a stated black does not hover to white', () => {
    const { main, hover } = paletteRole({ main: '#006699', contrastText: '#000' }, { text: 3, nonText: 2.5 }, page, page, 'host');
    expect(isDarker(main)).toBe(true);
    expect(isDarker(hover as string)).toBe(true);
  });

  it.each(ANY_SEED)('%s', (seed) => {
    for (const grounds of [[page], [page, '#000000'], ['#ffffff', page]]) {
      const { main, hover } = heldSolid({ ...typed(seed), dark: seed }, grounds, { text: 3, nonText: 1.5 });
      expect(isDarker(hover)).toBe(isDarker(main));
    }
  });

  it('a fill of the colour of the page has no side to stay on, and still hovers', () => {
    const { main, hover } = heldSolid({ ...typed(page), dark: page }, [page], { text: 3, nonText: 1 });
    expect(main).toBe(page);
    expect(getLuminance(hover)).not.toBe(getLuminance(page));
  });
});

describe('a colour the package cannot read', () => {
  const UNREAD = ['rgb(255 255 255)', 'rgba(255 0 0 / 50%)', 'rgb(100%, 0%, 0%)', 'rgb(300, 0, 0)', 'rgba(0, 0, 0, 2)', 'rgb(1, 2)', '#12', '#12345', '#ggg', 'var(--brand)', 'red', 'hsl(0, 120%, 50%)'];

  it.each(UNREAD)('%s stays as typed in every state', (seed) => {
    const { main, light, dark, hover, contrastText } = paletteRole(seed, AA_ROLE, '#fff', '#fff', 'host');
    expect([main, light, dark, hover]).toEqual([seed, seed, seed, seed]);
    expect(contrastText).toBe('#fff');
    expect(heldSolid({ ...typed('#6366F1'), main: seed }, ['#fff'], AA_ROLE).main).toBe(seed);
    expect(heldStops([seed], { contrastText: '#fff', inkStated: false }, ['#fff'], AA_ROLE).fills).toEqual([seed]);
  });

  it('leaves the readable stop beside it as typed, though it does not hold', () => {
    expect(heldStops(['#6366F1', 'var(--brand)'], { contrastText: '#fff', inkStated: false }, ['#fff'], { text: 7, nonText: 3 })).toEqual({ ink: '#fff', fills: ['#6366F1', 'var(--brand)'] });
  });

  it.each(UNREAD)('%s as a stated hover, a page or a common black is passed over', (other) => {
    const role = heldSolid({ ...typed('#6366F1'), hover: other }, ['#fff', other], AA_ROLE, { black: other });
    expect(role).toEqual(heldSolid(typed('#6366F1'), ['#fff'], AA_ROLE));
    // The page that can be read is still asked: a pale brand sinks into it.
    expect(heldSolid(typed('#FDE68A'), ['#fff', other], AA_ROLE).main).not.toBe('#FDE68A');
    expect(solidRole(themeOn('#fff', other), { ...typed('#FDE68A'), hover: '#FDE047' }).main).not.toBe('#FDE68A');
    expect(JSON.stringify(paletteRole({ main: '#7ED957', hover: other }, AA_ROLE, '#fff', '#fff', 'host'))).not.toContain('NaN');
  });

  it.each(['#abc', '#abcd', '#AABBCC', '#aabbccdd', 'rgb(1, 2, 3)', 'rgba(1,2,3,.5)', 'hsl(210, 50%, 40%)', 'hsla(-30, 50%, 40%, 1)', 'rgb(12.5, 0, 255)'])('%s is read', (color) => {
    expect(isReadable(color)).toBe(true);
  });
});
