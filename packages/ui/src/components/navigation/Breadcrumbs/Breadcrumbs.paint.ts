import type { BreadcrumbsBaseProps } from './Breadcrumbs.base';
import { BAR_GLASS, CRUMB_FOCUS, CRUMB_GLASS, CRUMB_WASH, MENU_GLASS_ALPHA } from './Breadcrumbs.metrics';
import { glassOf } from '../../../tokens/glass';
import type { InkLayer } from '../../../tokens/ink-for';
import { paintedBy } from '../../../tokens/page-around';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { roleTyped, roleWord } from '../../../tokens/role-paint';
import { shadowAt } from '../../../tokens/shadow';
import { markHere, statedWord } from '../../../tokens/words-on-fill';
import { washHere } from '../quiet-and-lit';

/** The trail's colours, for both renderers: each is the theme's, held on what the bar paints over what lies around it. */

type Variant = BreadcrumbsBaseProps['variant'];
type Color = BreadcrumbsBaseProps['color'];

/** The theme inside the bar: glass lets what lies around through, an elevated bar is the page's paper, the others paint nothing. */
const insideBar = (theme: RendererTheme, variant: Variant): RendererTheme => {
  if (variant === 'glass') return paintedBy(theme, { veil: true, paper: [BAR_GLASS.alpha, BAR_GLASS.hoverAlpha] });
  return variant === 'elevated' ? paintedBy(theme, {}) : theme;
};

/** The glass bar: its see-through paper at rest and under a pointer, the line round it, its shadow and the light on its top edge. */
export const glassBar = (theme: RendererTheme) => {
  const { background, divider, mode, text } = theme.palette;
  return {
    ground: glassOf({ color: background.paper, share: BAR_GLASS.alpha }),
    hover: glassOf({ color: background.paper, share: BAR_GLASS.hoverAlpha }),
    line: divider,
    shadow: shadowAt(BAR_GLASS.shadow[mode]),
    lifted: shadowAt(BAR_GLASS.hoverShadow[mode]),
    light: glassOf({ color: mode === 'dark' ? text.primary : background.paper, share: BAR_GLASS.highlight[mode] }),
  };
};

/** The current crumb: its word, `stated` by the part that draws the trail or the primary's, and on glass the wash it lies on. */
export const currentCrumb = (theme: RendererTheme, variant: Variant, stated?: string) => {
  const { primary } = theme.palette;
  const from = roleTyped(primary, CRUMB_GLASS.from);
  const to = roleTyped(primary, CRUMB_GLASS.to);
  const over: InkLayer[] = variant === 'glass' ? [[from, to]] : [];
  return {
    ink: statedWord(insideBar(theme, variant), stated ?? roleWord(primary), over),
    from,
    to,
    /** The one flat wash halfway along, for the renderer that draws no gradient. */
    between: roleTyped(primary, (CRUMB_GLASS.from + CRUMB_GLASS.to) / 2),
    line: roleTyped(primary, CRUMB_GLASS.border),
  };
};

/** A crumb that goes somewhere, in each state: what it lays under its word, and the word's ink there. */
export const linkCrumb = (theme: RendererTheme, variant: Variant) => {
  const inside = insideBar(theme, variant);
  const { primary, text } = inside.palette;
  const sheen = [roleTyped(primary, 0), roleTyped(primary, CRUMB_GLASS.to)] as const;
  const ground = {
    hover: washHere(inside, primary, variant === 'glass' ? CRUMB_WASH.glass : CRUMB_WASH.hover),
    pressed: washHere(inside, primary, { rest: CRUMB_WASH.hover, pressed: CRUMB_WASH.pressed }),
    focus: washHere(inside, primary, CRUMB_FOCUS.washAlpha),
  };
  const on = (ink: string, wash: string): string => statedWord(inside, ink, variant === 'glass' ? [wash, sheen] : [wash]);
  return {
    ink: statedWord(inside, text.secondary),
    hover: { ground: ground.hover, ink: on(roleWord(primary), ground.hover) },
    /** Under a pointer the word is already the primary's; `quiet` is the word of a finger, which hovers nothing first. */
    pressed: { ground: ground.pressed, ink: on(roleWord(primary), ground.pressed), quiet: on(text.secondary, ground.pressed) },
    focus: { ground: ground.focus, ink: on(text.secondary, ground.focus) },
    ring: markHere(inside, primary),
    /** What slides over the wash of a crumb on glass under a pointer. */
    sheen,
  };
};

/** The mark between two crumbs: the quiet ink, or the colour the caller picked. */
export const separatorInk = (theme: RendererTheme, variant: Variant, color: Color): string => {
  const inside = insideBar(theme, variant);
  return statedWord(inside, color === 'primary' || color === 'secondary' ? roleWord(inside.palette[color]) : inside.palette.text.secondary);
};

/** The list the crumbs that do not fit drop into: nearly opaque paper, over whatever it covers. */
export const crumbMenu = (theme: RendererTheme) => {
  const inside = paintedBy(theme, { veil: true, paper: [MENU_GLASS_ALPHA] });
  const { action, background, primary, text } = inside.palette;
  return {
    ground: glassOf({ color: background.paper, share: MENU_GLASS_ALPHA }),
    ink: statedWord(inside, text.secondary),
    hover: { ground: action.hover, ink: statedWord(inside, roleWord(primary), [action.hover]) },
  };
};
