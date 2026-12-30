import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { absoluteOver, inkOn, paintedOver, worstRatio } from './hold-contrast';
import { cardSurfaces, type InkTheme, nearestHeld } from './ink-for';
import { backOnPage, controlFill, isOnOwnFill } from './page-around';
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

const answers = remember<string>(200);

const groundsOf = (theme: DisabledTheme, { filled, on }: DisabledRequest): readonly string[] => {
  const around = (): readonly string[] => controlFill(theme) ?? cardSurfaces(isOnOwnFill(theme) ? backOnPage(theme) : theme);
  const bare = on ?? (theme.washes ?? []).reduce((under, wash) => paintedOver([wash], under), around());
  return filled ? paintedOver([theme.palette.action.disabledBackground], bare) : bare;
};

/**
 * The ink of the label: `from`, or white or black where that cannot be read, laid thicker and thicker by the walk of every other ink ({@link nearestHeld}).
 * A role the theme carries is read where it lands in the range on the grounds asked about; else it is calculated there.
 */
export function disabledInk(theme: DisabledTheme, request: DisabledRequest = {}): string {
  const { action, text } = theme.palette;
  const { filled, on, from = text.primary } = request;
  return answers(JSON.stringify([filled, on, from]), () => {
    const grounds = groundsOf(theme, request);
    if (![from, ...grounds].every(isReadable)) return action.disabled;
    const { min, aim, max } = resolveContrast(theme.contrast).disabledLabel;
    // The maximum is asked of the colour as a screen rounds it, which may read a hair higher than as typed.
    const lands = (ink: string): boolean => worstRatio(ink, grounds, 0) >= min && grounds.every((ground) => worstRatio(inkOn(ink, ground), [ground], 0) <= max);
    const carried = action[filled ? 'disabledOnFill' : 'disabledOnPage'];
    if (carried && !request.from && lands(carried)) return carried;
    const solid = worstRatio(from, grounds, 0) >= min ? from : absoluteOver(grounds, ABSOLUTE_INK);
    const making = (ratio: number): string => nearestHeld(alpha(solid, 0.01), grounds, ratio);
    const [aimed, least] = [making(aim), making(min)];
    // Grounds too far apart for the aim take the minimum on the worst, which passes the maximum least; where that lands no better, those a caller names (a gradient's stops) keep the aim.
    return lands(aimed) || (on && !lands(least)) ? aimed : least;
  }, theme);
}
