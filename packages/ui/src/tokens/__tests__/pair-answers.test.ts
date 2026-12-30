/**
 * WHICH OF THE PAIRS THAT HOLD IS ANSWERED (FUT-8028): the nearest shade there is, one ink for a role however it is
 * drawn, a hover that is seen, and an answer no caller can change. `./pair.test.ts` holds the two numbers themselves.
 */
import { describe, expect, it } from 'vitest';

import { decomposeColor, getLuminance } from '../color';
import { type Absolutes, holdContrast, inkOverWash, type MovedGrounds, softOnGrounds } from '../hold-contrast';
import { ABSOLUTE_INK } from '../absolute-ink.core';
import { allShades } from '../lightness';
import { heldSolid, type HeldStops, heldStops, solidOver, stopsOver, type TypedRole } from '../pair';
import { onGrounds, paletteRole } from '../palette-role';
import { remember } from '../remember';
import { heldTheme } from './held-theme';
import { channelShift, exactSeen, lightnessSteps } from './measure';

const AA_ROLE = { text: 4.5, nonText: 3 };
const near = 0.001;
/** The package keeps the lower of the exact ratio and MUI's rounded one, so a shade this close to a number may be passed over. */
const ROUNDING = 0.02;

const darkOf = (main: string): string => `rgb(${decomposeColor(main).values.map((value) => Math.trunc(value * 0.7)).join(', ')})`;
const host = (main: string, contrastText = '#fff', own: Partial<TypedRole> = {}): TypedRole => ({ main, dark: darkOf(main), contrastText, inkStated: true, ...own });
const ours = (main: string, contrastText = '#fff', own: Partial<TypedRole> = {}): TypedRole => host(main, contrastText, { inkStated: false, ...own });
const surface = (ground: string, typedOn = '#ffffff'): MovedGrounds => ({ grounds: [ground], typedOn: [typedOn] });
const over = (role: TypedRole, moved: MovedGrounds) => solidOver(role, heldSolid(role, ['#fff'], AA_ROLE), moved, AA_ROLE);
const stopOver = (role: TypedRole, moved: MovedGrounds) => stopsOver([role.main], role, heldStops([role.main], role, ['#fff'], AA_ROLE), moved, AA_ROLE);

describe('the nearest shade that holds', () => {
  it.each([
    ['#cc3300', '#fff', '#334155', { text: 4.5, nonText: 2 }, '#cd3300'],
    ['#006699', '#000', '#94a3b8', { text: 3, nonText: 2.5 }, '#006496'],
  ])('%s under %s on %s is a channel away, not at the end of the scale', (main, contrastText, page, numbers, answer) => {
    expect(paletteRole({ main, contrastText }, numbers, page, page, 'host')).toMatchObject({ main: answer, contrastText });
  });

  const SEEDS = ['#cc3300', '#006699', '#6366F1', '#33cc00', '#112233', '#FDE68A', '#808080'];
  const PAGES = ['#ffffff', '#121212', '#334155', '#94a3b8', '#e19e37'];
  const NUMBERS = [{ text: 3, nonText: 2.5 }, { text: 4.5, nonText: 2 }, { text: 7, nonText: 3 }];
  /** How many steps away the first shade of `color` is that `holds`, by the walk of `./measure`. */
  const stepsTo = (color: string, holds: (shade: string) => boolean): number => {
    const { lighter, darker } = lightnessSteps(color);
    return Math.min(...[lighter, darker].map((walk) => walk.findIndex(holds)).filter((at) => at >= 0));
  };
  /** The step `answer` is at, the nearest one where the two walks round a channel apart. */
  const stepOf = (color: string, answer: string): number => stepsTo(color, (shade) => channelShift(shade, answer) <= 1);

  it.each(PAGES.flatMap((page) => NUMBERS.map((numbers) => ({ page, ...numbers }))))('on $page at $text and $nonText, every one asked', ({ page, text, nonText }) => {
    const stands = (shade: string, min: number): boolean => exactSeen(shade, page) >= min + ROUNDING;
    for (const seed of SEEDS) {
      for (const role of [host(seed), host(seed, '#000'), ours(seed)]) {
        const { main, contrastText } = heldSolid(role, [page], { text, nonText });
        const wanted = Math.max(nonText, Math.min(text, exactSeen(seed, page)));
        const nearest = stepsTo(seed, (shade) => exactSeen(contrastText, shade) >= text + ROUNDING && stands(shade, wanted));
        if (main !== seed && Number.isFinite(nearest)) expect(stepOf(seed, main), `${seed} under ${role.contrastText}: ${main}`).toBeLessThanOrEqual(nearest);
      }
      const ink = holdContrast(seed, [page], text, ABSOLUTE_INK);
      const nearest = stepsTo(seed, (shade) => stands(shade, text));
      if (ink !== seed && Number.isFinite(nearest)) expect(stepOf(seed, ink), `${seed} as text: ${ink}`).toBeLessThanOrEqual(nearest);
    }
  });

  it('walks out from the colour, a step to each side, to both ends', () => {
    const [own, ...shades] = allShades('#6366F1', 'lighter');
    const { lighter, darker } = lightnessSteps('#6366F1');
    expect(own).toBe('#6366F1');
    expect(shades).toHaveLength(lighter.length + darker.length);
    shades.slice(0, 200).forEach((shade, i) => expect(channelShift(shade, (i % 2 ? darker : lighter)[Math.floor(i / 2)] ?? '')).toBeLessThanOrEqual(1));
    expect(shades).toEqual(expect.arrayContaining(['rgb(0, 0, 0)', 'rgb(255, 255, 255)']));
  });

  it('keeps the form and the alpha of an hsl()', () => {
    const held = holdContrast('hsla(216, 100%, 50%, 0.9)', ['#fff'], 4.5, ABSOLUTE_INK);
    expect(held).toMatch(/^hsla\(216, 100%, [\d.]+%, 0\.9\)$/);
    expect(exactSeen(held, '#fff')).toBeGreaterThanOrEqual(4.5 - near);
  });
});

describe('the ink of a role', () => {
  it.each([
    ['#009900', '#121212'],
    ['#6666ff', '#334155'],
    ['#cc3300', '#334155'],
    ['#7ED957', '#ffffff'],
    ['#112233', '#1E293B'],
  ])('%s on %s: a gradient of one stop is the solid, whoever stated the ink', (main, page) => {
    for (const nonText of [2, 2.5, 3]) {
      for (const text of [3, 4.5, 7]) {
        for (const role of [host(main), host(main, '#000'), ours(main)]) {
          const { ink, fills } = heldStops([main], role, [page], { text, nonText });
          const solid = heldSolid(role, [page], { text, nonText });
          expect({ ink, fills }, `${text} and ${nonText}`).toEqual({ ink: solid.contrastText, fills: [solid.main] });
        }
      }
    }
  });

  it('#009900 under a stated white keeps its place on a dark page in both', () => {
    expect(heldSolid(host('#009900'), ['#121212'], AA_ROLE).main).toBe('#009900');
    expect(heldStops(['#009900'], host('#009900'), ['#121212'], AA_ROLE).fills).toEqual(['#009900']);
  });

  it('is the nearest of the package\'s own over two stops', () => {
    expect(heldStops(['#006633', '#33cc00'], ours('#006633'), ['#fff'], AA_ROLE)).toEqual({ ink: '#000', fills: ['rgb(0, 135, 68)', 'rgb(43, 171, 0)'] });
  });

  it('is one that leaves a hover to be seen, before one that holds the rest alone', () => {
    expect(heldSolid(ours('#000033'), ['#1E293B'], AA_ROLE)).toMatchObject({ main: 'rgb(103, 103, 255)', contrastText: 'rgba(0, 0, 0, 0.87)' });
  });

  it('stated by the host stays on a surface too, as a solid and as a stop', () => {
    expect(over(host('#00cc00'), surface('#6265f1'))).toMatchObject({ main: 'rgb(0, 79, 0)', contrastText: '#fff' });
    expect(stopOver(host('#009900'), surface('#6265f1'))).toEqual({ ink: '#fff', fills: ['rgb(0, 55, 0)'] });
  });

  it('is another on a surface that is the same one typed otherwise', () => {
    const [onWhite, onItself] = ['#ffffff', '#6265f1'].map((typedOn) => over(host('#00cc00'), surface('#6265f1', typedOn)));
    expect(onItself).not.toEqual(onWhite);
    const [stopOnWhite, stopOnItself] = ['#ffffff', '#6265f1'].map((typedOn) => stopOver(host('#009900'), surface('#6265f1', typedOn)));
    expect(stopOnItself).not.toEqual(stopOnWhite);
  });
});

const BLACK = 'rgba(0, 0, 0, 0.87)';
const ENDS = { white: '#FFF8E1', black: '#1A1033' };
/** The violet the brand itself moves to: a surface filled with the primary. */
const ON_BRAND = surface('#6265f1');
const ON_ITSELF = surface('#6265f1', '#6265f1');
const TWO = ['#6366F1', '#33cc00'];

describe('two inks as near, and the ones a theme brings', () => {
  it('a theme\'s own white and black are tried, and so are the ends of the scale', () => {
    const solid = (contrastText: string, ends?: object) => heldSolid(ours('#6366F1', contrastText), ['#fff'], AA_ROLE, ends);
    expect(solid(BLACK, ENDS)).toMatchObject({ main: 'rgb(92, 95, 240)', contrastText: ENDS.white });
    expect(solid(BLACK)).toMatchObject({ main: 'rgb(98, 101, 241)', contrastText: '#fff' });
    const stop = (ends?: object) => heldStops(['#6366F1'], ours('#6366F1', BLACK), ['#fff'], AA_ROLE, ends);
    expect([stop(ENDS).ink, stop().ink]).toEqual([ENDS.white, '#fff']);
    expect(heldStops(TWO, ours('#6366F1'), ['#fff'], AA_ROLE, ENDS)).toEqual({ ink: '#000', fills: ['#6366F1', 'rgb(43, 171, 0)'] });
    expect(stopsOver(TWO, ours('#6366F1'), heldStops(TWO, ours('#6366F1'), ['#fff'], AA_ROLE, ENDS), ON_ITSELF, AA_ROLE, ENDS)).toEqual({ ink: ENDS.black, fills: ['rgb(109, 112, 242)', '#33cc00'] });
  });

  it('an end that cannot be read is never the ink', () => {
    expect(heldStops(TWO, ours('#6366F1'), ['#fff'], AA_ROLE, { white: 'var(--w)', black: 'var(--b)' })).toEqual(heldStops(TWO, ours('#6366F1'), ['#fff'], AA_ROLE));
  });

  it('a step to white and one to black as near: the end that separates better from the ground', () => {
    expect(holdContrast('rgb(69, 69, 69)', ['rgb(72, 72, 72)'], 2, ABSOLUTE_INK)).toBe('rgb(118, 118, 118)');
  });
});

describe('where no pair holds both numbers', () => {
  const FAR = ['#000', '#fff', '#777'];

  it.each(['#fff', '#000'])('a fill under a stated %s reads at the number, then stands as well as it can', (ink) => {
    expect(heldSolid(host('#6366F1', ink), FAR, AA_ROLE)).toEqual({ main: 'rgb(20, 24, 217)', contrastText: '#fff', hover: 'rgb(20, 24, 217)' });
  });

  it('an ink that reads at the number wins one that stands as well and does not', () => {
    expect(heldSolid(ours('#6366F1', '#808080'), ['#808080'], { text: 7, nonText: 6 })).toMatchObject({ main: 'rgb(0, 0, 0)', contrastText: '#fff' });
  });

  it('a pair that holds both but reads less on the page than typed is still one, and its hover shows', () => {
    const { main, hover } = heldSolid(ours('#757575'), ['#000', '#fff'], { text: 7, nonText: 2.5 });
    expect(exactSeen(main, '#000')).toBeLessThan(exactSeen('#757575', '#000'));
    expect(hover).not.toBe(main);
  });
});

describe('a pair on a surface', () => {
  const onto = (role: TypedRole, moved: MovedGrounds, ends?: object, pageOf = '#fff') => solidOver(role, heldSolid(role, [pageOf], AA_ROLE, ends), moved, AA_ROLE, ends);

  it('its hover sinks under neither the typed rest nor the typed `dark`', () => {
    expect(onto(host('#6366F1', '#000'), ON_ITSELF)).toMatchObject({ main: '#6366F1', hover: 'rgb(154, 155, 213)' });
    expect(onto(host('#6366F1'), surface('#112233', '#334455'))).toMatchObject({ main: 'rgb(98, 101, 241)', hover: 'rgb(72, 75, 177)' });
  });

  it('keeps the hover of the page where that one still fits', () => {
    expect(onto(host('#FDE68A', '#fff', { hover: '#1a237e' }), ON_BRAND)).toEqual({ main: 'rgb(125, 100, 2)', contrastText: '#fff', hover: '#1a237e' });
  });

  it('steps a hover in its own hue', () => {
    expect(onto(host('#33cc00'), ON_ITSELF)).toEqual({ main: 'rgb(20, 81, 0)', contrastText: '#fff', hover: 'rgb(18, 71, 0)' });
  });

  it('is another for another ink, `dark`, end or page', () => {
    const pale = { dark: '#99ff99' };
    expect(onto(ours('#6366F1', '#fff', pale), ON_BRAND)).toEqual({ main: 'rgb(207, 208, 251)', contrastText: BLACK, hover: '#99ff99' });
    expect(onto(host('#6366F1', '#fff', pale), ON_BRAND)).toEqual({ main: 'rgb(14, 16, 151)', contrastText: '#fff', hover: 'rgb(0, 55, 0)' });
    expect(onto(ours('#6366F1', '#fff', pale), ON_BRAND, ENDS).contrastText).toBe('rgba(26, 16, 51, 0.87)');
    const own = heldSolid(host('#6366F1'), ['#fff'], AA_ROLE);
    const [violet, green] = [undefined, pale].map((dark) => solidOver(host('#6366F1', '#fff', dark), own, ON_BRAND, AA_ROLE));
    expect(green?.hover).toBe('rgb(0, 55, 0)');
    expect(violet?.hover).not.toBe(green?.hover);
    expect(heldSolid(host('#6366F1', '#fff', { dark: '#112233' }), ['#fff'], AA_ROLE).hover).toBe('#112233');
  });

  it('each stop is held under what that one was, for the ink and the ends it is asked with', () => {
    const stops = (role: TypedRole, ends?: object) => stopsOver(TWO, role, heldStops(TWO, role, ['#fff'], AA_ROLE), ON_BRAND, AA_ROLE, ends);
    expect(stops(host('#6366F1'))).toEqual({ ink: '#fff', fills: ['rgb(14, 16, 151)', 'rgb(20, 79, 0)'] });
    expect(stops(ours('#6366F1'))).toEqual({ ink: BLACK, fills: ['rgb(207, 208, 251)', 'rgb(52, 207, 0)'] });
    expect(stops(ours('#6366F1'), ENDS).ink).toBe('rgba(26, 16, 51, 0.87)');
    const own = heldStops(TWO, ours('#6366F1'), ['#fff'], AA_ROLE);
    expect(stopsOver(TWO, ours('#6366F1'), own, ON_BRAND, AA_ROLE).ink).toBe(BLACK);
    expect(stopsOver(TWO, ours('#6366F1', '#000'), own, ON_BRAND, AA_ROLE).ink).toBe('#000');
  });

  it('is asked of the page\'s answer it is given, not of another for the same stops', () => {
    const [sunk, clear] = [['#6366F1'], ['rgb(14, 16, 151)']].map((fills) => ({ ink: '#fff', fills }));
    expect(stopsOver(['#6366F1'], host('#6366F1'), clear as HeldStops, ON_BRAND, AA_ROLE)).toBe(clear);
    expect(stopsOver(['#6366F1'], host('#6366F1'), sunk as HeldStops, ON_BRAND, AA_ROLE)).not.toBe(sunk);
  });

  it('stays as typed beside a stop that cannot be read', () => {
    const [stops, role] = [['var(--x)', '#6366F1'], host('#6366F1', '#000')];
    const held = heldStops(stops, role, ['#fff'], AA_ROLE);
    expect(held).toEqual({ ink: '#000', fills: stops });
    expect(stopsOver(stops, role, held, ON_BRAND, AA_ROLE)).toBe(held);
  });
});

describe('the hover of a solid', () => {
  it.each(['#000', '#010101', '#fff'])('is seen on %s', (seed) => {
    for (const page of ['#ffffff', '#808080']) {
      const { main, hover } = paletteRole(seed, {}, page, page, 'host');
      expect(channelShift(main, hover ?? main), page).toBeGreaterThanOrEqual(10);
    }
  });

  it('is the one each role states', () => {
    expect(heldSolid(host('#1565C0'), ['#fff'], AA_ROLE).hover).toBe(darkOf('#1565C0'));
    expect(heldSolid(host('#1565C0', '#fff', { hover: '#1a237e' }), ['#fff'], AA_ROLE).hover).toBe('#1a237e');
  });

  it('is the farthest shade there is where none shows', () => {
    expect(heldSolid(host('#112233', '#FFE08A'), ['#121212'], AA_ROLE)).toEqual({ main: 'rgb(50, 100, 150)', contrastText: '#FFE08A', hover: 'rgb(52, 104, 156)' });
  });

  it('is the one stated for a fill that cannot be read', () => {
    expect(heldSolid(host('#6366F1', '#fff', { main: 'var(--x)', hover: '#123456' }), ['#fff'], AA_ROLE).hover).toBe('#123456');
  });

  it('is a step of the fill that moved, not of its `dark`', () => {
    expect(heldSolid(host('#003366', '#000'), ['#fff'], AA_ROLE)).toEqual({ main: 'rgb(0, 114, 227)', contrastText: '#000', hover: 'rgb(0, 122, 243)' });
  });
});

describe('a wash, a tint or an end the package cannot read', () => {
  const UNREAD = ['rgb(0 0 0 / 4%)', 'var(--x)'];
  const page = heldTheme({ contrast: AA_ROLE });
  const on = (palette: object) => ({ ...page, grounds: ['#6366F1'], palette: { ...page.palette, ...palette } });

  it.each(UNREAD.flatMap((typed) => (['hover', 'selected', 'focus'] as const).map((key) => [key, typed] as const)))('action.%s as %s stays as typed, and the inks still read', (key, typed) => {
    const { action, text } = onGrounds(on({ action: { ...page.palette.action, focus: 'rgba(0, 0, 0, 0.12)', [key]: typed } })).palette;
    expect((action as unknown as Record<string, string>)[key]).toBe(typed);
    expect(exactSeen(text.primary, '#6366F1')).toBeGreaterThanOrEqual(4.5 - near);
  });

  it.each(UNREAD)('%s as a tint stays, as a common end is passed over', (typed) => {
    const absolutes: Absolutes = ABSOLUTE_INK;
    expect(softOnGrounds('#6366F1', typed, [0.1, 0.2], page, 4.5, absolutes).washes).toEqual([{ color: typed, share: 0.1 }, { color: typed, share: 0.2 }]);
    const plain = onGrounds(on({})).palette;
    for (const end of ['black', 'white']) expect(onGrounds(on({ common: { [end]: typed } })).palette.text, end).toEqual(plain.text);
  });

  it.each(UNREAD)('%s under an ink or as its ground leaves the ink as it reads on the others', (typed) => {
    expect(inkOverWash('#6366F1', typed, '#fff', 0.1, ABSOLUTE_INK, 4.5)).toBe('#6366F1');
    const both = inkOverWash('#6366F1', '#6366F1', [typed, '#fff'], 0.1, ABSOLUTE_INK, 4.5);
    expect(both).toBe(inkOverWash('#6366F1', '#6366F1', '#fff', 0.1, ABSOLUTE_INK, 4.5));
    expect(both).not.toBe('#6366F1');
  });

  it.each(UNREAD)('%s as the `dark` of a role leaves the pair of the page, solid or see-through', (dark) => {
    const role = host('#6366F1', '#fff', { dark });
    const held = heldSolid(role, ['#fff'], AA_ROLE);
    expect(over(role, surface('#6265f1'))).toBe(held);
    expect(paletteRole({ main: 'rgba(99, 102, 241, 0.4)', dark }, AA_ROLE, '#fff', '#fff', 'host').main).toBe('rgba(99, 102, 241, 0.4)');
  });
});

describe('an answer handed to every caller', () => {
  it('cannot be changed by one of them, and leaves theirs alone', () => {
    const role = host('#009900');
    const own = { ink: '#fff', fills: ['#009900'] };
    const answers = [heldSolid(role, ['#fff'], AA_ROLE), heldStops([role.main], role, ['#fff'], AA_ROLE), over(role, surface('#6265f1')), stopOver(role, surface('#6265f1'))];
    for (const answer of answers) {
      expect(Object.isFrozen(answer)).toBe(true);
      for (const value of Object.values(answer)) expect(Object.isFrozen(value)).toBe(true);
    }
    expect(stopsOver([role.main], role, own, surface('#fff'), AA_ROLE)).toBe(own);
    expect(Object.isFrozen(own) || Object.isFrozen(own.fills)).toBe(false);
  });

  it('is kept until the limit, and calculated again past it', () => {
    const kept = remember<string>(2);
    const asked: string[] = [];
    const ask = (key: string): string => kept(key, () => { asked.push(key); return key; });
    for (const key of ['a', 'a', 'b', 'c', 'c', 'a']) ask(key);
    expect(asked).toEqual(['a', 'b', 'c', 'a']);
  });
});

describe('a solid moved off a darker surface keeps its hover on the side of its rest (FUT-8028)', () => {
  it('on #94a3b8', () => {
    const ground = '#94a3b8';
    const least = { text: 3, nonText: 1.5 };
    const role = host('#ffffff', '#000', { dark: '#000000' });
    const { main, hover } = solidOver(role, heldSolid(role, ['#808080'], least), surface(ground, '#808080'), least);
    expect(main).toBe('#ffffff');
    expect(getLuminance(hover)).toBeGreaterThan(getLuminance(ground));
  });
});
