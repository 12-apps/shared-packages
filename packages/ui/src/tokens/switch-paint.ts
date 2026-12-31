import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import type { ControlRole } from './control-role';
import { disabledInk } from './disabled-ink';
import { paintedOver, rgbaValues, worstRatio } from './hold-contrast';
import { inkFor } from './ink-for';
import { surroundings, sweepImage } from './notice';
import { sweepPoints } from './notice-gradient';
import { remember } from './remember';
import { chosenSolid, paleEnd } from './toggle-paint';

/**
 * THE COLOURS OF A SWITCH, FOR BOTH RENDERERS (FUT-8235): the track off and on, the thumb, and the one ink every word and
 * icon on the track takes in each state, held at the number the theme declares on what really lies there.
 *
 * The knob of a switch that is off stays white on any track: it is the convention, and its place says the state.
 */

type SwitchTheme = Parameters<typeof chosenSolid>[0] & { palette: { common?: { white?: string; black?: string }; action: { disabled: string } } };

export interface SwitchRequest extends ControlRole {
  look: 'ios' | 'android' | 'material' | 'default';
  glass?: boolean;
  gradient?: boolean;
  /** A renderer with no gradient, which draws the first stop alone, and whose glass keeps no brand once on; `offThumb` is its knob while disabled. */
  flat?: { offThumb: string };
}

/** The share of its colour each part keeps. */
const SHARE = {
  track: { ios: 0.1, android: 0.2, material: 0.3, default: 0.3 },
  glass: { track: 0.1, thumb: 0.9, line: 0.2 },
  gradient: { light: 0.3, main: 0.2 },
  glow: { halo: 0.6, inset: 0.2 },
  pointer: 0.2,
  ring: 0.2,
  iosThumb: [0.04, 0.12, 0.08],
  iosTrack: [0.1, 0.12],
  /** What is left of the iOS track's soft inner shade where an icon starts. */
  iosInside: 0.04,
} as const;

/** What a disabled track keeps of itself. */
export const DISABLED_TRACK = { rest: 0.3, checked: 0.5 } as const;

export interface SwitchState {
  /** The track's colour, a gradient's first stop. */
  track: string;
  /** Every stop of a gradient, in order. */
  sweep?: readonly string[];
  /** That gradient, as CSS writes it. */
  image?: string;
  /** Every word and icon on the track. */
  ink: string;
  thumb: string;
  /** The turning ring inside the thumb. */
  spinner: string;
  /** The keyboard's ring, inside the thumb. */
  ring: string;
  /** While disabled: the track with its fade already in the colours, the ink on it, and the knob. */
  off: { track: string; sweep?: readonly string[]; image?: string; ink: string; thumb: string };
}

export interface SwitchColours {
  rest: SwitchState;
  checked: SwitchState;
  /** The hairline of a `glass` track and thumb. */
  pane: string;
  halo: { hover: string; glow: string; inset: string };
  ripple: string;
  /** The layers of the iOS shadows, in the order they are drawn. */
  iosThumb: readonly string[];
  iosTrack: readonly string[];
}

const faded = (color: string, share: number): string => alpha(color, (rgbaValues(color)[3] ?? 1) * share);

interface Part {
  stops: readonly string[];
  /** What the track draws inside its edge, under an icon near it. */
  shade?: string;
  /** The ink wanted; `isHeld` when it is a solid's own answer already. */
  ink: string;
  isHeld: boolean;
  thumb: string;
  fade: number;
  /** Which way its gradient runs. */
  degrees: number;
}

const bar = (stops: readonly string[], degrees: number): Pick<SwitchState, 'track' | 'sweep' | 'image'> => ({
  track: stops[0] as string,
  ...(stops.length > 1 && { sweep: stops, image: sweepImage(degrees, stops) }),
});

/** Every opaque colour the track shows over what lies around, those between two stops of a gradient included. */
const groundsOf = (stops: readonly string[], around: readonly string[]): string[] => [
  ...new Set(
    around.flatMap((under) => {
      const laid = stops.flatMap((stop) => paintedOver([stop], [under]));
      return laid.length > 1 ? laid.slice(1).flatMap((to, at) => sweepPoints(laid[at] as string, to)) : laid;
    }),
  ),
];

/** A solid's own ink, laid whole where a shade over the fill takes it under the theme's number: which end of the scale it is stays the solid's answer. */
const wholeOn = ({ contrast }: SwitchTheme, ink: string, grounds: readonly string[]): string => {
  const { text } = resolveContrast(contrast);
  return worstRatio(ink, grounds, text) >= text ? ink : alpha(ink, 1);
};

const stateOf = (theme: SwitchTheme, { role, flat, glass }: SwitchRequest, { stops, ink, isHeld, thumb, fade, degrees, shade }: Part): SwitchState => {
  const around = surroundings(theme);
  const under = groundsOf(stops, around);
  const shaded = shade ? [...under, ...paintedOver([shade], under)] : under;
  const solidInk = shade ? wholeOn(theme, ink, shaded) : ink;
  const quiet = stops.map((stop) => faded(stop, fade));
  const offThumb = flat && !glass ? flat.offThumb : thumb;
  return {
    ...bar(stops, degrees),
    ink: isHeld ? solidInk : inkFor(theme, { ink, on: [shaded] }),
    thumb,
    spinner: inkFor(theme, { ink: role.main, on: [paintedOver([offThumb], under)], as: 'nonText' }),
    ring: inkFor(theme, { ink: alpha(role.main, SHARE.ring), on: [paintedOver([thumb], under)], as: 'nonText' }),
    off: { ...bar(quiet, degrees), ink: disabledInk(theme, { on: groundsOf(quiet, around) }), thumb: offThumb },
  };
};

const restStops = ({ palette }: SwitchTheme, { look, glass, gradient, flat, role }: SwitchRequest, black: string): readonly string[] => {
  if (glass) return [alpha(palette.background.paper, SHARE.glass.track)];
  const stops = [alpha(role.light, SHARE.gradient.light), alpha(role.main, SHARE.gradient.main)];
  if (gradient) return flat ? stops.slice(0, 1) : stops;
  return [alpha(look === 'ios' ? black : palette.action.disabled, SHARE.track[look])];
};

const checkedPart = (theme: SwitchTheme, { color, role, glass, gradient, flat }: SwitchRequest): Pick<Part, 'stops' | 'ink' | 'isHeld'> => {
  if (glass && flat) return { stops: [alpha(theme.palette.background.paper, SHARE.glass.track)], ink: theme.palette.text.primary, isHeld: false };
  const { fill, ink, hover } = chosenSolid(theme, color, role);
  if (!gradient) return { stops: [fill], ink, isHeld: true };
  const pale = paleEnd(theme, color, role, ink);
  return { stops: flat ? [pale] : [pale, fill, hover], ink, isHeld: true };
};

const calculated = (theme: SwitchTheme, request: SwitchRequest): SwitchColours => {
  const { role, glass } = request;
  const { background, common, divider, text } = theme.palette;
  const { white = ABSOLUTE_INK.white, black = ABSOLUTE_INK.black } = common ?? {};
  const pane = glass ? alpha(background.paper, SHARE.glass.thumb) : undefined;
  const checked = checkedPart(theme, request);
  const shade = request.look === 'ios' && !request.flat ? alpha(black, SHARE.iosInside) : undefined;
  return {
    rest: stateOf(theme, request, { stops: restStops(theme, request, black), ink: text.secondary, isHeld: false, thumb: pane ?? white, fade: DISABLED_TRACK.rest, degrees: 135, shade }),
    checked: stateOf(theme, request, { ...checked, thumb: pane ?? checked.ink, fade: DISABLED_TRACK.checked, degrees: 90, shade }),
    pane: alpha(divider, SHARE.glass.line),
    halo: { hover: alpha(role.main, SHARE.pointer), glow: alpha(role.main, SHARE.glow.halo), inset: alpha(role.main, SHARE.glow.inset) },
    ripple: alpha(role.main, SHARE.pointer),
    iosThumb: SHARE.iosThumb.map((share) => alpha(black, share)),
    iosTrack: SHARE.iosTrack.map((share) => alpha(black, share)),
  };
};

const looks = remember<SwitchColours>(200);

export const switchColours = (theme: SwitchTheme, request: SwitchRequest): SwitchColours => looks(JSON.stringify(request), () => calculated(theme, request), theme);
