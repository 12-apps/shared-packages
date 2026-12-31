/**
 * THE INKS AND FILLS OF A THEME ON A GROUND THAT IS NOT ITS PAGE (FUT-8028): inside a surface filled with a role,
 * whose colour may have moved, or on the `grounds` a theme states. Every ratio is measured by `./measure`.
 */
import { describe, expect, it } from 'vitest';

import { decomposeColor } from '../color';
import { inkOn, keptOn, losesOn, softOnGrounds, washAway } from '../hold-contrast';
import { handedDown, hoverOver, pageAround, surfaceAround, wordGrounds } from '../page-around';
import { augmentColor, discOnFill, inkOnFill, markInk, onGrounds, paletteRole, roleAsText, roleInk, solidGround, solidOnFill, solidRole, stepAsText, stopsOf, wordInk } from '../palette-role';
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

  it('that is see-through keeps its opacity where it reads', () => {
    expect(wordInk(inside('#112233'), 'rgba(255, 255, 255, 0.9)')).toBe('rgba(255, 255, 255, 0.9)');
  });

  it.each(FILLS)('is white or black, whichever reads better, where a fill of %s leaves it unread', (fill) => {
    const ink = inkOnFill(inside(fill), fill);
    expect(exactSeen(ink, fill)).toBeCloseTo(Math.max(exactSeen('#fff', fill), exactSeen('#000', fill)), 5);
  });

  it.each(FILLS)('walks to a shade that reads for a word on %s', (fill) => {
    expect(exactSeen(wordInk(inside(fill), fill), fill)).toBeGreaterThanOrEqual(NUMBERS.text);
  });

  it('is left where the theme\'s own white and black read worse still', () => {
    const theme = inside('#7a7a7a');
    const faded = { ...theme, palette: handedDown({ ...theme.palette, common: { white: '#cccccc', black: '#444444' } }, palette) };
    expect(exactSeen('#ffffff', '#7a7a7a')).toBeLessThan(NUMBERS.text);
    expect(inkOnFill(faded, '#ffffff')).toBe('#ffffff');
  });

  it('a role as text is drawn as the surface hands it', () => {
    expect(roleAsText(inside('#112233'), augmentColor('#334455'))).toBe('#334455');
  });

  it.each(['rgb(255 255 255)', 'rgba(300, 0, 0, .5)'])('%s, which no ratio is read from, stays as typed', (ink) => {
    expect(inkOn(ink, '#112233')).toBe(ink);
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

describe('a solid of the theme', () => {
  it('that holds is handed back itself', () => {
    expect(solidRole(page, palette.primary)).toBe(palette.primary);
  });

  it('that states a hover is calculated all the same where it sinks into the page', () => {
    const { main } = solidRole(page, { main: '#eeeeee', contrastText: '#000', hover: '#dddddd' });
    expect(worst(main, PAGE)).toBeGreaterThanOrEqual(NUMBERS.nonText - near);
  });

  it('that is see-through is painted as it shows on the paper', () => {
    expect(solidRole(page, { main: 'rgba(0, 0, 0, 0.6)', contrastText: '#fff', hover: 'rgba(0, 0, 0, 0.7)' })).toMatchObject({ main: 'rgb(102, 102, 102)', contrastText: '#fff', hover: 'rgb(77, 77, 77)' });
    const { ink, fills } = stopsOf(page, ['rgba(0, 0, 0, 0.6)'], { contrastText: '#fff', inkStated: false });
    expect({ ink, fills }).toEqual({ ink: '#fff', fills: ['rgb(102, 102, 102)'] });
  });

  it('that is see-through hovers on its own `dark` where its ink does not read on the solid\'s hover', () => {
    const { contrastText, hover } = paletteRole({ main: 'rgba(99, 102, 241, 0.4)', contrastText: '#fff' }, NUMBERS, '#fff', '#fff', 'host');
    expect({ contrastText, hover }).toEqual({ contrastText: 'rgba(0, 0, 0, 0.87)', hover: 'rgb(181, 181, 220)' });
  });

  it('calculated once keeps whose word its ink was', () => {
    const once = paletteRole('#7ED957', NUMBERS, '#fff', '#fff', 'host');
    expect(paletteRole(once, NUMBERS, '#fff', '#fff', 'host').declared?.inkStated).toBe(false);
  });

  it('calculated on the grounds behind it already is not held on them once more', () => {
    const contrast = { text: 7, nonText: 4.5 };
    const on = (heldOn: string[]) => ({ ...page, contrast, heldOn });
    const again = (heldOn: string[], typedOn: string[]) => ({ ...on(heldOn), pageTheme: page, grounds: heldOn, typedOn });
    const [solids, green] = [['#6a3cd4', '#7479ca'], typed('#13ed0b')];
    for (const held of [solidRole, solidGround]) expect(held(again(solids, ['#ef25ba', '#310221']), green)).toEqual(held(on(solids), green));
    const [grounds, brown] = [['#9f4344', '#3ea717'], { contrastText: '#fff', inkStated: false }];
    expect(stopsOf(again(grounds, ['#1d0890', '#982da0']), ['#6d311c', '#33cc00'], brown)).toEqual(stopsOf(on(grounds), ['#6d311c', '#33cc00'], brown));
  });

  it('leaves a pale disc and its ink as they are where its fill did not move', () => {
    const pale = { ground: '#eeeeee', ink: '#aaaaaa' };
    expect(discOnFill(page, pale, typed('#112233'))).toBe(pale);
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

describe('the stops of a gradient that moved', () => {
  it('are judged on a surface by the ones typed, not by themselves', () => {
    const WHITE = { contrastText: '#fff', inkStated: false };
    const [ground, moved, asTyped] = ['#6366F1', '#5a5de8', '#112233'];
    const { fills: [fill = ''] } = stopsOf(inside(ground), [moved], WHITE, undefined, [asTyped]);
    expect(exactSeen(moved, ground)).toBeLessThan(NUMBERS.nonText);
    expect(exactSeen(fill, ground)).toBeGreaterThanOrEqual(NUMBERS.nonText - near);
    expect(stopsOf(inside(ground), [moved], WHITE).fills).toEqual([moved]);
  });
});

describe('a role as text', () => {
  it('is as typed on the page where it reads there', () => {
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

  it('whose fill did not move is held all the same where it stands on the page without reading', () => {
    const role = paletteRole({ main: '#0E9F6E', contrastText: '#000' }, NUMBERS, '#fff', '#fff', 'host');
    expect(role.main).toBe('#0E9F6E');
    expect(exactSeen(role.main, '#fff')).toBeLessThan(NUMBERS.text);
    expect(exactSeen(roleAsText(page, role), '#fff')).toBeGreaterThanOrEqual(NUMBERS.text);
  });

  it('is drawn on a painted surface as that one handed it down', () => {
    const { primary } = heldTheme({ contrast: NUMBERS, palette: { primary: '#7ED957' } }).palette;
    expect(roleAsText(inside('#112233'), primary)).toBe(primary.main);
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

  it('is calculated once, and is not calculated again', () => {
    const theme = standingOn('#6366F1');
    const held = onGrounds(theme);
    expect(onGrounds(theme)).toBe(held);
    expect(onGrounds(held)).toBe(held);
  });

  it('starts from the page\'s roles inside a surface, and leaves a host\'s own palette there alone', () => {
    const surface = { ...page, pageTheme: page, ...{ grounds: ['#6366F1'], typedOn: ['#6366F1'] } };
    const moved = { ...palette, primary: palette.danger };
    const inner = { ...surface, palette: handedDown(moved, palette) };
    expect(onGrounds(inner).palette).toEqual(onGrounds(standingOn('#6366F1')).palette);
    expect(roleAsText(inner, inner.palette.primary)).toBe(roleAsText(standingOn('#6366F1'), palette.primary));
    const own = { ...surface, palette: { ...moved } };
    expect(onGrounds(own)).toBe(own);
  });
});

describe('the quiet inks and washes on the grounds a theme states', () => {
  const FOCUS = 'rgba(0, 0, 0, 0.12)';
  const ACTIVE = 'rgba(0, 0, 0, 0.54)';
  const DISABLED = 'rgba(0, 0, 0, 0.38)';
  const on = (ground: string, typedOn = '#ffffff', disabled = DISABLED) =>
    onGrounds({ ...page, grounds: [ground], typedOn: [typedOn], palette: { ...palette, text: { ...palette.text, disabled }, action: { ...palette.action, focus: FOCUS, active: ACTIVE } } }).palette;

  it.each(FILLS)('on %s the second ink reads on every wash, and an active mark stands', (ground) => {
    const { text, action } = on(ground);
    for (const wash of [action.hover, action.selected, action.focus]) expect(exactSeen(text.secondary, inkOn(wash, ground)), wash).toBeGreaterThanOrEqual(NUMBERS.text - near);
    expect(exactSeen(action.active, ground)).toBeGreaterThanOrEqual(NUMBERS.nonText - near);
    expect(exactSeen(inkOn(action.focus, ground), ground)).toBeGreaterThanOrEqual(exactSeen(inkOn(FOCUS, '#ffffff'), '#ffffff') - 2 * ROUNDING);
  });

  it('a second ink that reads on the bare ground alone is held on its wash too', () => {
    const { text, action } = onGrounds({ ...standingOn('#ffffff'), palette: { ...palette, text: { ...palette.text, secondary: '#767676' } } }).palette;
    expect(exactSeen('#767676', '#ffffff')).toBeGreaterThanOrEqual(NUMBERS.text);
    expect(exactSeen(text.secondary, inkOn(action.hover, '#ffffff'))).toBeGreaterThanOrEqual(NUMBERS.text - near);
  });

  it.each(FILLS)('on %s a disabled text reads as it did on the ground as typed, and no more', (ground) => {
    const { disabled } = on(ground).text;
    const was = exactSeen(DISABLED, '#ffffff');
    expect(exactSeen(disabled, ground)).toBeGreaterThanOrEqual(was - ROUNDING);
    const [r, g, b, opacity = 1] = decomposeColor(disabled).values;
    if (disabled !== DISABLED) expect(exactSeen(`rgba(${r}, ${g}, ${b}, ${opacity - 0.02})`, ground)).toBeLessThan(was);
  });

  it('a disabled text that still reads as it did stays as typed', () => {
    expect(on('#ffffff', '#ffffff', '#9e9e9e').text.disabled).toBe('#9e9e9e');
  });

  it('an ink that moves keeps the form it was typed in', () => {
    const theme = { ...standingOn('#112233'), palette: { ...palette, text: { ...palette.text, primary: '#222222' } } };
    expect(onGrounds(theme).palette.text.primary).toMatch(/^#[0-9a-f]{6}$/i);
  });
});

describe('a mark and a wash on a ground that moved', () => {
  const ENDS = { white: '#fff', black: '#000' };
  const on = (ground: string, typedOn: string) => ({ ...page, heldOn: [ground], typedOn: [typedOn] });
  const laid = (ink: string, color: string, share: number, ground: string, typedOn: string) => washAway(ink, { color, share }, on(ground, typedOn), ENDS);

  it('a mark over its number on both has lost nothing', () => {
    expect(losesOn('#000', { grounds: ['#eee'], typedOn: ['#fff'] }, NUMBERS.text)).toBe(false);
  });

  it('one that read under its number goes back to what it read, not up to the number', () => {
    const mark = keptOn('#5555aa', '#fff', { grounds: ['#5050a0'], typedOn: ['#7070c0'] }, NUMBERS.nonText);
    expect(mark).toBe('rgb(112, 112, 184)');
    expect(exactSeen(mark, '#5050a0')).toBeGreaterThanOrEqual(exactSeen('#5555aa', '#7070c0') - ROUNDING);
  });

  it('a wash is laid thicker until it shows as it did', () => {
    expect(laid('#fff', '#fff', 0.08, '#6265f1', '#121212')).toEqual({ color: '#000', share: 0.12 });
  });

  it('a wash that reads but does not show is laid from the other end only where the ink reads there', () => {
    expect(laid('#fff', '#000', 0.04, '#000', '#fff')).toEqual({ color: '#fff', share: 0.06 });
    expect(laid('#777', '#fff', 0.04, '#000', '#fff')).toEqual({ color: '#000', share: 0.04 });
  });

  it('the wash of a soft control is laid from the end that shows, though its ink reads on the other', () => {
    expect(softOnGrounds('#1a1a1a', '#1a1a1a', [0.08], on('#ffffff', '#ffffff'), NUMBERS.text, ENDS)).toEqual({ ink: '#1a1a1a', washes: [{ color: '#000', share: 0.08 }] });
  });

  it('a see-through ink over a ground that cannot be read stays as typed', () => {
    for (const ground of ['rgb(0 0 0 / 4%)', 'var(--x)']) expect(inkOn('rgba(0, 0, 0, 0.5)', ground)).toBe('rgba(0, 0, 0, 0.5)');
  });
});

describe('the hover wash of a part', () => {
  it('is laid over its paper inside a ground a part describes or not, and alone on the page (FUT-9516)', () => {
    const palette = { action: { hover: '#000' }, background: { paper: '#fff' } };
    const themes = [{}, { grounds: ['#24507a'] }, { paintedOn: { grounds: [], typedOn: [] } }].map((keys) => ({ palette, ...keys }));
    expect(themes.map((theme) => hoverOver(theme, 0.1, false))).toEqual(Array(3).fill('rgba(0, 0, 0, 0.1)'));
    expect(themes.map((theme) => inkOn(hoverOver(theme, 0.1, true), '#24507a'))).toEqual([inkOn('rgba(0, 0, 0, 0.1)', '#24507a'), ...Array(2).fill(inkOn('rgba(0, 0, 0, 0.1)', '#fff'))]);
  });
});
