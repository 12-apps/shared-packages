import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, isReadable } from './color';
import { type DisabledLabelRange, resolveContrast } from './contrast.core';
import { absoluteOver, inkOn, paintedOver, worstRatio } from './hold-contrast';
import { cardSurfaces, type InkTheme } from './ink-for';
import { backOnPage, fillAround, isOnOwnFill } from './page-around';
import { remember } from './remember';

/**
 * THE LABEL OF A CONTROL THAT IS OFF, CALCULATED FROM THE THEME (FUT-9516).
 *
 * It is quiet and still read: the theme's `contrast.disabledLabel` says between which two ratios, on the ground the
 * label really stands on. One ink cannot serve the disabled fill and the bare page, so a theme has one for each, and a
 * component says which of the two it stands on. No component states the colour or the range.
 *
 * Making a theme calculates neither: each is solved the first time a label that is off is drawn, and once per theme.
 */

/** The two roles of a palette's `action`, which a host may state: one left out is calculated when it is first read. */
export interface DisabledRoles {
  disabledOnFill?: string;
  disabledOnPage?: string;
}

/** What the ink is calculated from. */
interface DisabledSource {
  text: { primary: string };
  action: DisabledRoles & { disabled: string; disabledBackground: string };
}

export interface DisabledTheme extends InkTheme {
  palette: InkTheme['palette'] & DisabledSource;
}

export interface DisabledRequest {
  /** Whether the control keeps the theme's `disabledBackground` under its label; without it, it stands on what lies around. */
  filled?: boolean;
  /** What really lies there, where it is not the page: a soft ground, the stops of a gradient that stays painted. */
  on?: readonly string[];
  /** The ink to quieten: the body ink unless named. */
  from?: string;
}

/** The most `ink` can read at on `ground`: `worstRatio` answers the lower of the colour as typed and as a screen rounds it. */
const mostOn = (ink: string, ground: string): number => Math.max(...[ink, inkOn(ink, ground)].map((shade) => worstRatio(shade, [ground], Infinity)));

const PERCENT = Array.from({ length: 100 }, (_, index) => index + 1);

/**
 * `from`, as see-through as the range asks on every one of `grounds`; white or black where `from` cannot be read there.
 * Where no ink lands on all of them, it makes `apart` on the one it reads worst on, and passes the maximum on the others.
 */
function quietened(from: string, grounds: readonly string[], { min, aim, max }: DisabledLabelRange, apart: number): string {
  const least = (ink: string): number => worstRatio(ink, grounds, max);
  const most = (ink: string): number => Math.max(...grounds.map((ground) => mostOn(ink, ground)));
  const ink = isReadable(from) && least(alpha(from, 1)) >= min ? from : absoluteOver(grounds, ABSOLUTE_INK);
  const shades = PERCENT.map((share) => alpha(ink, share / 100));
  const making = (ratio: number): string => shades.find((shade) => least(shade) >= ratio) ?? alpha(ink, 1);
  const aimed = making(aim);
  if (most(aimed) <= max) return aimed;
  // The grounds lie far apart: the strongest ink still under the maximum, where that makes the minimum on all of them; else what `apart` asks on the worst.
  const under = shades.filter((shade) => most(shade) <= max).pop();
  return under !== undefined && least(under) >= min ? under : making(apart);
}

const answers = remember<string>(200);

const groundsOf = (theme: DisabledTheme, { filled, on }: DisabledRequest): string[] => {
  const around = on ?? fillAround(theme) ?? cardSurfaces(isOnOwnFill(theme) ? backOnPage(theme) : theme);
  const bare = around.filter(isReadable);
  return filled ? paintedOver([theme.palette.action.disabledBackground], bare) : bare;
};

/** The ink of the label. A role the theme carries is read where it lands in the range on the grounds asked about; else it is calculated there. */
export function disabledInk(theme: DisabledTheme, request: DisabledRequest = {}): string {
  const { action, text } = theme.palette;
  const { filled = false, on, from = text.primary } = request;
  return answers(JSON.stringify([filled, on, from]), () => {
    const grounds = groundsOf(theme, request);
    if (grounds.length === 0 || !grounds.every(isReadable)) return action.disabled;
    const range = resolveContrast(theme.contrast).disabledLabel;
    const carried = request.from === undefined ? action[filled ? 'disabledOnFill' : 'disabledOnPage'] : undefined;
    const lands = (ink: string): boolean => isReadable(ink) && grounds.every((ground) => worstRatio(ink, [ground], 0) >= range.min && mostOn(ink, ground) <= range.max);
    if (carried !== undefined && lands(carried)) return carried;
    // Surfaces nobody told apart get the minimum on the worst, which passes the maximum least; named grounds (a gradient's stops) get the aim.
    return quietened(from, grounds, range, on ? range.aim : range.min);
  }, theme);
}
