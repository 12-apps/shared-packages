import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha, isReadable } from './color';
import { type DisabledLabelRange, resolveContrast } from './contrast.core';
import { absoluteOver, holdContrast, inkOn, paintedOver, rgbaValues, worstRatio } from './hold-contrast';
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

/** What says whether an ink is in the range on `grounds`: asked of it as typed and as a screen rounds it, which may read a hair higher or lower. */
const rangeOn = (grounds: readonly string[], { min, max }: { min: number; max: number }): Record<'reads' | 'lands', (ink: string) => boolean> => {
  const painted = (ink: string): number[] => grounds.map((ground) => worstRatio(inkOn(ink, ground), [ground], 0));
  const reads = (ink: string): boolean => Math.min(worstRatio(ink, grounds, 0), ...painted(ink)) >= min;
  return { reads, lands: (ink) => reads(ink) && Math.max(...painted(ink)) <= max };
};

/** `ink`, one hundredth thicker. */
const thicker = (ink: string): string => alpha(ink, Math.min(1, (rgbaValues(ink)[3] ?? 1) + 0.01));

const litOn = (fill: readonly string[] | undefined): string | undefined => fill && absoluteOver(fill, ABSOLUTE_INK);

interface Around {
  /** Whether a caller named the grounds. */
  isNamed: boolean;
  /** White or black, whichever a label that is on takes on the fill that lies around. */
  lit: string | undefined;
}

/**
 * `from`, or white or black where that cannot be read, laid thicker and thicker by the walk of every other ink
 * ({@link nearestHeld}). On stops so far apart that neither end is read on both, the shade between them that
 * reads best on its worst one takes their place, and is laid as thin as the range asks.
 */
function solvedOn(grounds: readonly string[], range: DisabledLabelRange, from: string, { isNamed, lit }: Around): string {
  const { reads, lands } = rangeOn(grounds, range);
  const quieten = (solid: string): string => {
    const making = (ratio: number): string => nearestHeld(alpha(solid, 0.01), grounds, ratio);
    const typed = making(range.min);
    const [aimed, least] = [making(range.aim), reads(typed) ? typed : thicker(typed)];
    // Grounds too far apart for the aim take the minimum on the worst, which passes the maximum least; where that lands no better, those a caller names (a gradient's stops) keep the aim.
    return lands(aimed) || (isNamed && !lands(least)) ? aimed : least;
  };
  const isRead = (solid: string): boolean => worstRatio(solid, grounds, 0) >= range.min;
  // No shade makes an endless ratio, so the walk answers with the best there is.
  const end = absoluteOver(grounds, ABSOLUTE_INK);
  const quiet = quieten([from, end].find(isRead) ?? holdContrast(end, grounds, Infinity, ABSOLUTE_INK));
  // On stops too far apart, the ink of the label that is on, quietened, is the one that stays under it on both.
  return lit && !lands(quiet) && isRead(lit) ? quieten(lit) : quiet;
}

/**
 * The ink of the label. A role the theme carries is read where it lands in the range on the grounds asked about; else it
 * is calculated there ({@link solvedOn}).
 */
export function disabledInk(theme: DisabledTheme, request: DisabledRequest = {}): string {
  const { action, text } = theme.palette;
  const { filled, on, from = text.primary } = request;
  return answers(JSON.stringify([filled, on, from]), () => {
    const grounds = groundsOf(theme, request);
    if (![from, ...grounds].every(isReadable)) return action.disabled;
    const range = resolveContrast(theme.contrast).disabledLabel;
    const carried = action[filled ? 'disabledOnFill' : 'disabledOnPage'];
    if (carried && !request.from && rangeOn(grounds, range).lands(carried)) return carried;
    return solvedOn(grounds, range, from, { isNamed: Boolean(on), lit: litOn(on ? undefined : controlFill(theme)) });
  }, theme);
}
