import { GLASS_BAR_ALPHA, GLASS_BAR_BORDER_ALPHA, TRACK_ALPHA } from './Progress.metrics';
import { glassOf, paneOf } from '../../../tokens/glass';
import type { InkTheme } from '../../../tokens/ink-for';
import { maybeOver, type PaintedRole, roleBannerLine, roleGradient, roleHalo } from '../../../tokens/role-paint';
import { markHere, statedMark, wordBeside } from '../../../tokens/words-on-fill';

/** The role a progress is drawn in, with the darker step its gradient ends at. */
export interface ProgressRole extends PaintedRole {
  dark?: string;
}

/** How many characters of a label stay clear of the arc around them: `75%` does, `100%` does not. */
const FITS_THE_HOLE = 3;

/**
 * What both renderers paint a progress with. The fill tells how far it got, so it is a mark, held on what lies around the
 * bar and on the track beside it; what is still empty is a faint share of that mark,
 * which shows on a tint and stays quieter than the fill on a filled `Box`.
 */
export const progressPaint = (theme: InkTheme, role: ProgressRole) => {
  const track = glassOf(paneOf(markHere(theme, role), TRACK_ALPHA));
  const over = [maybeOver(track)];
  const held = (ink: string): string => statedMark(theme, ink, over);
  const fill = markHere(theme, role, over);
  return {
    fill,
    track,
    run: roleGradient(90, `${fill} 0%`, `${held(role.dark ?? fill)} 100%`),
    glass: { fill: held(glassOf(paneOf(fill, GLASS_BAR_ALPHA))), line: roleBannerLine(role, GLASS_BAR_BORDER_ALPHA) },
    /** `ink` for the `label` in the middle of a dial: one too wide for the hole lies on the arc at its ends, so it reads on both, where a shade does. */
    word: (ink: string, label: string): string => (label.length > FITS_THE_HOLE ? wordBeside(theme, ink, fill) : ink),
    glow: (share: number): string => roleHalo(role, share),
  };
};
