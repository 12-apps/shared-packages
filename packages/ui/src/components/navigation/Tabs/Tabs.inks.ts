import type { TabCount, TabsBaseProps, TabsVariant } from './Tabs.base';
import { COUNT_PILL, ENCLOSED_TAB, PILL_TAB, TAB_CLOSE, TAB_DIVIDER_ALPHA } from './Tabs.metrics';
import { controlPaint, type SolidPaint } from '../../../tokens/brand-fill';
import { glassOf } from '../../../tokens/glass';
import { isTranslucent, paintedOver } from '../../../tokens/hold-contrast';
import type { InkLayer } from '../../../tokens/ink-for';
import { fillAround, type SurfaceKeys } from '../../../tokens/page-around';
import { solidRole } from '../../../tokens/palette-role';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { type PaintedRole, roleHalo, roleWash, roleWord } from '../../../tokens/role-paint';
import { slabUnder } from '../../../tokens/seam-and-slab';
import { markHere, statedMark, statedWord } from '../../../tokens/words-on-fill';
import { idleLine, markBeside, plainWash, washHere, withWord } from '../quiet-and-lit';

/**
 * The strip's colours, for both renderers: each is the theme's, held on what the tab paints over what lies around it.
 * `hot` is a tab under a pointer on the web, and under a press on a device.
 */

/** A colour under a word or a glyph, and the ink there. */
export interface Look {
  ground: string;
  ink: string;
}

type Color = TabsBaseProps['color'];
type Tone = NonNullable<TabCount['tone']>;

/** One tab: its variant, and whether it is the selected one. */
export interface TabPlace {
  variant: TabsVariant;
  selected: boolean;
}

/** A tab as it stands under a part of it: `hot` where it paints its hot ground. */
export interface TabUnder extends TabPlace {
  hot: boolean;
}

const NOTHING = 'transparent';

/** The selected pill: the brand as typed, its ink, its hover and its glow. */
export const selectedPill = (theme: RendererTheme): SolidPaint & { glow: string } => ({
  ...controlPaint(theme, 'primary', theme.palette.primary),
  glow: roleHalo(theme.palette.primary, PILL_TAB.shadow.opacity),
});

/** What a tab paints under its label, at rest and hot. The web's plain tab never turns hot: a pointer lays nothing there. */
export const tabGround = (theme: RendererTheme, { variant, selected }: TabPlace): { rest: string; hot: string } => {
  const { background, primary, text } = theme.palette;
  if (variant === 'enclosed' && selected) return { rest: background.paper, hot: background.paper };
  if (variant === 'enclosed') {
    return {
      rest: slabUnder(theme, text.secondary, plainWash(theme, 'hover'), ENCLOSED_TAB.slab),
      hot: slabUnder(theme, text.secondary, plainWash(theme, 'selected'), ENCLOSED_TAB.hoverSlab),
    };
  }
  if (variant === 'default') return { rest: NOTHING, hot: plainWash(theme, 'hover') };
  if (variant === 'underline') return { rest: NOTHING, hot: NOTHING };
  const { fill, hover } = selectedPill(theme);
  return selected ? { rest: fill, hot: hover } : { rest: NOTHING, hot: washHere(theme, primary, PILL_TAB.hoverWash) };
};

const layer = (ground: string): InkLayer[] => (ground === NOTHING ? [] : [ground]);

/** What the tab under a part paints there. */
const underPart = (theme: RendererTheme, place: TabUnder): InkLayer[] => layer(tabGround(theme, place)[place.hot ? 'hot' : 'rest']);

/** A tab's label, at rest and hot, as what the tab paints there lets it read. */
export const tabInk = (theme: RendererTheme, place: TabPlace, color: Color = 'primary'): { rest: string; hot: string } => {
  const { variant, selected } = place;
  const { [color]: picked, primary, text } = theme.palette;
  if (isSolid(place)) {
    const { ink } = selectedPill(theme);
    return { rest: ink, hot: ink };
  }
  const { rest, hot } = tabGround(theme, place);
  // The underline strip writes its selected and its hot tab in the primary, whatever the colour.
  const own = selected ? roleWord(variant === 'underline' ? primary : picked) : text.secondary;
  return {
    rest: statedWord(theme, own, layer(rest)),
    hot: statedWord(theme, variant === 'underline' ? roleWord(primary) : own, layer(hot)),
  };
};

/** The selected tab's bar: `from` one end `to` the other where it runs, flat in `from` or in the colour the caller `stated` where it does not. */
export const indicatorPaint = (theme: RendererTheme, stated?: string): { from: string; to: string } => {
  const { primary } = theme.palette;
  // The tab over the bar may be washed, and what lies under the bar is not.
  const held = (ink: string | PaintedRole): string => markBeside(theme, ink, plainWash(theme, 'hover'));
  return stated === undefined
    ? { from: held(primary), to: held(primary.dark) }
    : { from: held(stated), to: held(stated) };
};

/** The line under the strip, and round an enclosed tab. */
export const stripLine = (theme: RendererTheme): string => idleLine(theme, theme.palette.divider);

/** The rule between two tabs. */
export const tabRule = (theme: RendererTheme): string => glassOf({ color: theme.palette.divider, share: TAB_DIVIDER_ALPHA });

/** A solid alarm and its ink: the danger count, and the badge over a tab's corner. */
export const alarmLook = (theme: RendererTheme, alarm: PaintedRole & { contrastText: string }): Look => {
  const { main, contrastText } = solidRole(theme, alarm);
  return { ground: main, ink: contrastText };
};

/** Whether the tab is the selected pill: a solid fill, whose brand shows through a wash. */
export const isSolid = ({ variant, selected }: TabPlace): boolean => selected && variant === 'pills';

/** The count pill, by what the count asks for: a wash on the tab, or that wash `onPaper`, as on the selected pill and on every tab of a device. */
export const countLook = (theme: RendererTheme, tone: Tone, alarm: Parameters<typeof alarmLook>[1], place: TabUnder, onPaper = isSolid(place)): Look => {
  const { action, background, text, warning } = theme.palette;
  if (tone === 'danger') return alarmLook(theme, alarm);
  const ink = tone === 'warning' ? roleWord(warning) : text.secondary;
  // Over the page's paper the wash is the page's.
  const onPage = (): string => (tone === 'warning' ? roleWash(warning, COUNT_PILL.warningWash) : action.selected);
  const here = (): string => (tone === 'warning' ? washHere(theme, warning, COUNT_PILL.warningWash) : plainWash(theme, 'selected'));
  const ground = onPaper ? paintedOver([onPage()], [background.paper]).join() : here();
  return { ground, ink: statedWord(theme, ink, [...underPart(theme, place), ground]) };
};

/**
 * The count pill on the web, `hot` its ink in a tab under a pointer. A screen may paint the tab a ground and a word of its own, so no ink is left on a
 * wash it was not held on: a neutral count keeps the theme's grey, or goes with the tab's word where that reads on the wash, and any other has its wash as one solid colour.
 */
export const countOnTab = (theme: RendererTheme & SurfaceKeys, tone: Tone, alarm: Parameters<typeof alarmLook>[1], place: TabPlace, color?: Color): Look & { hot: string } => {
  const [rest, hot] = [false, true].map((pointed) => ({ ...place, hot: pointed && place.variant !== 'default' })) as [TabUnder, TabUnder];
  const { ground, ink } = countLook(theme, tone, alarm, rest);
  const look = { ground, ink, hot: countLook(theme, tone, alarm, hot).ink };
  const around = fillAround(theme) ?? [theme.palette.background.paper];
  // The wash over the stops of a gradient has no one colour.
  if (!isTranslucent(ground) || around.length > 1) return look;
  if (tone === 'neutral') {
    const words = tabInk(theme, place, color);
    const reads = (word: string, under: TabUnder): boolean => statedWord(theme, word, [...underPart(theme, under), ground]) === word;
    const grey = (held: string): string => withWord(theme, theme.palette.text.secondary, held);
    const inks = { ground, ink: grey(ink), hot: grey(look.hot) };
    if ((inks.ink === ink && inks.hot === look.hot) || (reads(words.rest, rest) && reads(words.hot, hot))) return inks;
  }
  const tab = tabGround(theme, place).rest;
  const solid = paintedOver([ground], tab === NOTHING ? around : paintedOver([tab], around)).join();
  return { ground: solid, ink, hot: ink };
};

/** The browser's own focus ring round the close affordance, which it draws near black in every theme. */
export const closeRing = (theme: RendererTheme, place: TabUnder): string =>
  isSolid(place) ? selectedPill(theme).ink : statedMark(theme, theme.palette.text.primary, underPart(theme, place));

/** The close affordance, at rest and hot: in the alarm's colour, and on the selected pill, where a grey or a red glyph is lost, in the pill's own ink. */
export const closeLook = (theme: RendererTheme & SurfaceKeys, alarm: PaintedRole, place: TabUnder): { rest: Look; hot: Look } => {
  // The glyph's grey is the page's in every theme, so the fill of a `Box` around is named even where the words' inks are solved on it.
  const fill = fillAround(theme);
  const under = [...(fill ? [fill] : []), ...underPart(theme, place)];
  if (isSolid(place)) {
    const { ink } = selectedPill(theme);
    const ground = glassOf({ color: ink, share: TAB_CLOSE.hoverWash });
    return { rest: { ground: NOTHING, ink }, hot: { ground, ink: statedMark(theme, ink, [...under, ground]) } };
  }
  const ground = washHere(theme, alarm, TAB_CLOSE.hoverWash);
  return {
    rest: { ground: NOTHING, ink: statedMark(theme, theme.palette.action.active, under) },
    hot: { ground, ink: markHere(theme, alarm, [...under, ground]) },
  };
};
