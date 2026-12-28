/**
 * THE INKS AND FILLS OF A THEME ON A GROUND THAT IS NOT ITS PAGE (FUT-8028): inside a surface filled with a role,
 * whose colour may have moved, or on the `grounds` a theme states. Every ratio is measured by `./measure`.
 */
import { describe, expect, it } from 'vitest';

import { decomposeColor } from '../color';
import { handedDown, pageAround, surfaceAround, wordGrounds } from '../page-around';
import { discOnFill, inkOnFill, markInk, onGrounds, roleAsText, roleInk, solidGround, solidOnFill, solidRole, stepAsText, stopsOf, wordInk } from '../palette-role';
import { heldTheme } from './held-theme';
import { exactSeen } from './measure';

const NUMBERS = { text: 4.5, nonText: 3 };
const near = 0.001;
const page = heldTheme({ contrast: NUMBERS });
const { palette } = page;
const PAGE = [palette.background.default, palette.background.paper];

/** The page's theme inside a surface that paints `ground`, typed as `typedOn`. */
const inside = (ground: string, typedOn = ground) => ({
  ...page,
  palette: handedDown({ ...palette }, palette),
  pageTheme: page,
  paintedOn: { grounds: [ground], typedOn: [typedOn] },
});
/** The page's theme calculated on `ground` in place of its page. */
const standingOn = (ground: string) => ({ ...page, grounds: [ground], typedOn: [ground] });
const channels = (color: string): number[] => decomposeColor(color).values.slice(0, 3);
const worst = (color: string, on: readonly string[]): number => Math.min(...on.map((ground) => exactSeen(color, ground)));
/** MUI rounds a luminance to 3 decimals, and the package keeps the lower of that reading and the exact one: 2.829 for a pair at 2.833. */
const ROUNDING = 0.01;
/** What a fill has to read on a ground: the number, or what the typed colour read there as typed, as the package measures it. */
const kept = (typed: string, typedOn: string, min: number): number => Math.min(min - near, exactSeen(typed, typedOn) - ROUNDING);

const FILLS = ['#6366F1', '#8B5CF6', '#7ED957', '#112233', '#0E9F6E', '#FDE68A', '#808080', '#d32f2f'];
const typed = (main: string) => ({ main, dark: main, contrastText: '#fff' });
/** Every fill on a surface of every fill. */
const pairs = () => FILLS.flatMap((ground) => FILLS.map((main) => ({ ground, main })));

describe('which ground is behind a theme', () => {
  it('is the painted one under the palette handed down for the page', () => {
    const theme = inside('#112233', '#111111');
    expect(pageAround(theme)).toBe(page);
    expect(surfaceAround(theme)).toEqual({ grounds: ['#112233'], typedOn: ['#111111'] });
    expect(wordGrounds(theme)).toEqual(['#112233']);
  });

  it('is the page again under a palette of the host\'s own, and on the page itself', () => {
    const own = { ...inside('#112233'), palette: { ...palette } };
    for (const theme of [own, page]) {
      expect(pageAround(theme)).toBeUndefined();
      expect(surfaceAround(theme)).toBeUndefined();
      expect(wordGrounds(theme)).toBeUndefined();
    }
  });
});

describe('an ink handed to a surface', () => {
  it.each([inkOnFill, wordInk])('%o leaves it on the page, and where it reads', (held) => {
    expect(held(page, '#eeeeee')).toBe('#eeeeee');
    expect(held(inside('#112233'), '#eeeeee')).toBe('#eeeeee');
  });

  it.each(FILLS)('is white or black, whichever reads better, where a fill of %s leaves it unread', (fill) => {
    const ink = inkOnFill(inside(fill), fill);
    expect(exactSeen(ink, fill)).toBeCloseTo(Math.max(exactSeen('#fff', fill), exactSeen('#000', fill)), 5);
  });

  it.each(FILLS)('walks to a shade that reads for a word on %s', (fill) => {
    expect(exactSeen(wordInk(inside(fill), fill), fill)).toBeGreaterThanOrEqual(NUMBERS.text);
  });

  it('is held on the paper of a part that is back on the page', () => {
    const ink = wordInk({ ...page, backOn: ['#ffffff'] } as typeof page, '#aaaaaa');
    expect(exactSeen(ink, '#ffffff')).toBeGreaterThanOrEqual(NUMBERS.text);
  });

  it('a mark moves only where the ground moved and took its contrast', () => {
    expect(markInk(page, '#5555aa')).toBe('#5555aa');
    expect(markInk(inside('#5050a0'), '#5555aa')).toBe('#5555aa');
    const [was, now] = ['#ffffff', '#5050a0'];
    const mark = markInk(inside(now, was), '#5555aa');
    expect(exactSeen('#5555aa', now)).toBeLessThan(NUMBERS.nonText);
    expect(exactSeen(mark, now)).toBeGreaterThanOrEqual(NUMBERS.nonText);
  });
});

describe('a solid on a filled surface', () => {
  it.each(pairs())('$main on $ground reads, and shows as well as it did as typed', ({ ground, main }) => {
    const { main: rest, hover, contrastText } = solidRole(inside(ground), typed(main));
    for (const fill of [rest, hover]) {
      expect(exactSeen(contrastText, fill)).toBeGreaterThanOrEqual(NUMBERS.text - near);
      expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(kept(main, ground, NUMBERS.nonText));
    }
  });

  it.each(pairs())('as a ground, $main on $ground is judged as it rests', ({ ground, main }) => {
    const { main: rest, contrastText } = solidGround(inside(ground), typed(main));
    expect(exactSeen(contrastText, rest)).toBeGreaterThanOrEqual(NUMBERS.text - near);
    expect(exactSeen(rest, ground)).toBeGreaterThanOrEqual(kept(main, ground, NUMBERS.nonText));
  });

  it('is the page\'s own pair on some of those grounds, and another on others', () => {
    const onPage = (main: string) => solidRole(page, typed(main)).main;
    const same = pairs().map(({ ground, main }) => solidRole(inside(ground), typed(main)).main === onPage(main));
    expect(new Set(same)).toEqual(new Set([true, false]));
  });

  it('as a ground it stays the page\'s where only its hover would sink', () => {
    const differ = pairs().filter(({ ground, main }) => solidGround(inside(ground), typed(main)).main !== solidRole(inside(ground), typed(main)).main);
    expect(differ.length).toBeGreaterThan(0);
    for (const { ground, main } of differ) expect(solidGround(inside(ground), typed(main))).toEqual(solidRole(page, typed(main)));
  });

  it.each(pairs())('a disc of $main on the solid fill of $ground reads and shows', ({ ground, main }) => {
    const [disc, under] = [solidOnFill(page, typed(main), typed(ground)), solidRole(page, typed(ground))];
    expect(exactSeen(disc.contrastText, disc.main)).toBeGreaterThanOrEqual(NUMBERS.text - near);
    for (const fill of [under.main, under.hover]) expect(exactSeen(disc.main, fill)).toBeGreaterThanOrEqual(kept(main, ground, NUMBERS.nonText));
  });

  it.each(FILLS)('a pale disc on the solid fill of %s shows as it did, under an ink that reads', (fill) => {
    const under = solidRole(page, typed(fill));
    const pale = { ground: '#d8d8f8', ink: '#222222' };
    const { ground, ink } = discOnFill(page, pale, typed(fill));
    expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(NUMBERS.text);
    for (const each of [under.main, under.hover]) expect(exactSeen(ground, each)).toBeGreaterThanOrEqual(kept(pale.ground, fill, NUMBERS.nonText));
  });
});

describe('the stops of a gradient', () => {
  const STOPS = ['#6366F1', '#FDE68A'];
  const WHITE = { contrastText: '#fff', inkStated: false };

  it('hold one ink, and stand on the page', () => {
    const { ink, fills } = stopsOf(page, STOPS, WHITE);
    for (const fill of fills) {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(NUMBERS.text - near);
      expect(worst(fill, PAGE)).toBeGreaterThanOrEqual(NUMBERS.nonText - near);
    }
  });

  it.each(FILLS)('on a surface of %s none shows less than as typed', (ground) => {
    const { ink, fills } = stopsOf(inside(ground), STOPS, WHITE);
    fills.forEach((fill, i) => {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(NUMBERS.text - near);
      expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(kept(STOPS[i] ?? '', ground, NUMBERS.nonText));
    });
  });
});

describe('a role as text', () => {
  it('is as typed on the page where its fill did not move', () => {
    const { success } = palette;
    expect(success.declared?.main).toBe(success.main);
    expect(roleAsText(page, success)).toBe(success.main);
    expect(roleInk(page, success)).toBe(success.main);
  });

  it('that moved reads on the page under the hover wash too; the brand\'s own token stays', () => {
    const lime = heldTheme({ contrast: NUMBERS, palette: { primary: '#7ED957' } });
    const { primary, action } = lime.palette;
    expect(primary.main).not.toBe('#7ED957');
    const ink = roleAsText(lime, primary);
    const share = Number(/([\d.]+)\)$/.exec(action.hover)?.[1]);
    for (const ground of PAGE) {
      expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(NUMBERS.text);
      expect(share).toBeGreaterThan(0);
      expect(exactSeen(ink, `rgb(${channels(ground).map((value) => Math.round(value * (1 - share))).join(', ')})`)).toBeGreaterThanOrEqual(NUMBERS.text - 0.05);
    }
    expect(roleInk(lime, primary)).toBe(primary.main);
  });

  it.each(FILLS)('reads on a stated ground of %s, and so does a step', (ground) => {
    const theme = standingOn(ground);
    for (const ink of [roleAsText(theme, theme.palette.primary), roleInk(theme, theme.palette.primary), stepAsText(theme, theme.palette.primary.light)]) {
      expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(NUMBERS.text);
    }
    expect(stepAsText(page, palette.primary.light)).toBe(palette.primary.light);
  });
});

describe('the palette on the grounds a theme states', () => {
  it.each(FILLS)('every role and both text inks read on %s', (ground) => {
    const held = onGrounds(standingOn(ground)).palette;
    for (const role of [held.primary, held.danger, held.neutral]) expect(exactSeen(role.contrastText, role.main)).toBeGreaterThanOrEqual(NUMBERS.text - near);
    for (const ink of [held.text.primary, held.text.secondary]) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(NUMBERS.text);
  });

  it('is the theme itself where it states none', () => {
    expect(onGrounds(page)).toBe(page);
  });
});
