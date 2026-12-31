import { ABSOLUTE_INK } from './absolute-ink.core';
import { controlPaint, type FillRole, isBrand, type SolidPaint } from './brand-fill';
import { brandRamp } from './brand-ramp';
import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import { disabledInk, type DisabledTheme } from './disabled-ink';
import { absoluteAway, holdContrast, paintedOver } from './hold-contrast';
import { inkFor } from './ink-for';
import { type NoticeTheme, solidOnNotice, surroundings } from './notice';
import { remember } from './remember';

/**
 * THE COLOURS OF A TOGGLE, FOR BOTH RENDERERS (FUT-8235): what it paints at rest, under a pointer, chosen and off, and the ink of
 * its words in each, held at the number the theme declares on what really lies there. Everything it lays under a pointer
 * (`circle`, `sheen`) goes UNDER the words, and is counted here.
 */

type ToggleTheme = NoticeTheme & DisabledTheme & Parameters<typeof solidOnNotice>[0];

/** The colour a control is asked for, by name (which says whether it is a brand's), and the role it is painted from. */
export interface ControlRole {
  color: string;
  role: FillRole & { dark: string; light: string };
}

export interface ToggleRequest extends ControlRole {
  variant?: 'default' | 'outline' | 'soft';
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
}

/** The share of its colour each wash keeps. */
const WASH = { soft: 0.1, softChosen: 0.2, hover: 0.08, circle: 0.2, glass: 0.1, lit: 0.08, litHover: 0.12, sheen: 0.1 } as const;
const HALO = { hover: 0.15, chosen: 0.3, lifted: 0.4, glow: 0.6 } as const;

export interface ToggleState {
  ground: string;
  ink: string;
}

export interface ToggleColours {
  rest: ToggleState;
  hover: ToggleState;
  chosen: ToggleState;
  chosenHover: ToggleState;
  /** The image of a chosen `gradient`, over its ground. */
  sweep?: string;
  /** The line around it: the variant's own, and a chosen fill's. */
  edge: string;
  chosenEdge: string;
  /** The hairline of a `glass` one. */
  pane: string;
  /** What grows under a pointer, and the image of the light across a chosen fill. */
  circle: string;
  sheen: string;
  halo: Record<keyof typeof HALO, string>;
  /** The label while it is off, not chosen and chosen. */
  off: string;
  chosenOff: string;
  /** Every opaque colour that may lie under what the caller puts inside, not chosen and chosen. */
  stands: { rest: readonly string[]; chosen: readonly string[] };
}

/** A chosen fill and its one ink: a brand as typed, any other role held as every solid of the package is. */
export const chosenSolid = (theme: ToggleTheme, color: string, role: ToggleRequest['role']): SolidPaint => controlPaint(theme, color, role, () => solidOnNotice(theme, role));

/** The pale end of a chosen gradient, moved until the ink of the fill reads on it. */
export const paleEnd = (theme: ToggleTheme, color: string, role: ToggleRequest['role'], ink: string): string =>
  isBrand(color) ? brandRamp(theme, color, role).light : holdContrast(role.light, [ink], resolveContrast(theme.contrast).text, ABSOLUTE_INK);

const NOTHING = 'transparent';

const across = (stops: readonly string[]): string => `linear-gradient(135deg, ${stops.join(', ')})`;

/** What a chosen one lies on: see-through for `soft`, the page's own light for a bare `glow`, else the solid. */
type Chosen = { ground: string; hover: string; ink: string; solid: boolean; sweep?: readonly string[] };

const chosenGround = (theme: ToggleTheme, { variant, color, role, gradient, glow }: ToggleRequest): Chosen => {
  const solid = chosenSolid(theme, color, role);
  if (gradient) return { ground: solid.fill, hover: solid.fill, ink: solid.ink, solid: true, sweep: [paleEnd(theme, color, role, solid.ink), solid.fill, solid.hover] };
  if (glow) {
    const word = theme.palette.text.primary;
    return { ground: alpha(word, WASH.lit), hover: alpha(word, WASH.litHover), ink: word, solid: false };
  }
  if (variant === 'soft') return { ground: alpha(role.main, WASH.softChosen), hover: alpha(role.main, WASH.softChosen), ink: role.main, solid: false };
  return { ground: solid.fill, hover: solid.hover, ink: solid.ink, solid: true };
};

const restGround = ({ palette }: ToggleTheme, { variant, role, glass }: ToggleRequest): string => {
  if (glass) return alpha(palette.background.paper, WASH.glass);
  return variant === 'soft' ? alpha(role.main, WASH.soft) : NOTHING;
};

/** A ground that is not painted has no colour to read: the one around shows through it whole. */
const laid = (ground: string, on: readonly string[]): string[] => (ground === NOTHING ? [...on] : paintedOver([ground], on));

const calculated = (theme: ToggleTheme, request: ToggleRequest): ToggleColours => {
  const { variant = 'default', role } = request;
  const { main } = role;
  const { text, divider } = theme.palette;
  const around = surroundings(theme);
  const circle = alpha(main, WASH.circle);
  const under = (ground: string, on = around): string[] => laid(ground, on);
  const circled = (grounds: readonly string[]): string[] => [...grounds, ...paintedOver([circle], grounds)];
  const word = variant === 'default' ? text.primary : main;
  const held = (ink: string, on: readonly string[]): string => inkFor(theme, { ink, on: [[...new Set(on)]] });
  const line = (ink: string): string => inkFor(theme, { ink, on: [around], as: 'nonText' });

  const [rest, hover] = [restGround(theme, request), alpha(main, WASH.hover)];
  const [restOn, hoverOn] = [under(rest), circled(under(hover))];

  const chosen = chosenGround(theme, request);
  const sheen = alpha(absoluteAway(chosen.ink, ABSOLUTE_INK), WASH.sheen);
  const chosenOn = chosen.sweep ?? under(chosen.ground);
  const chosenHoverOn = chosen.solid ? (chosen.sweep ?? under(chosen.hover)) : circled(under(chosen.hover));
  // A solid's ink is its own answer already, and its host may have stated it.
  const inkOf = (on: readonly string[]): string => (chosen.solid ? chosen.ink : held(chosen.ink, on));

  return {
    rest: { ground: rest, ink: held(word, restOn) },
    hover: { ground: hover, ink: held(word, hoverOn) },
    chosen: { ground: chosen.ground, ink: inkOf(chosenOn) },
    chosenHover: { ground: chosen.hover, ink: inkOf(chosenHoverOn) },
    sweep: chosen.sweep && across(chosen.sweep),
    edge: line(main),
    chosenEdge: line(chosen.solid ? chosen.ground : main),
    pane: alpha(divider, WASH.softChosen),
    circle,
    sheen: across([NOTHING, sheen]),
    halo: { hover: alpha(main, HALO.hover), chosen: alpha(main, HALO.chosen), lifted: alpha(main, HALO.lifted), glow: alpha(main, HALO.glow) },
    off: disabledInk(theme, { on: restOn }),
    chosenOff: disabledInk(theme, { on: chosenOn, from: chosen.ink }),
    stands: { rest: [...new Set([...restOn, ...hoverOn])], chosen: [...new Set([...chosenOn, ...chosenHoverOn])] },
  };
};

const looks = remember<ToggleColours>(200);

export const toggleColours = (theme: ToggleTheme, request: ToggleRequest): ToggleColours => looks(JSON.stringify(request), () => calculated(theme, request), theme);
