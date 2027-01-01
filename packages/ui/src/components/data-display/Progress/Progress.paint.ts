import { GLASS_BAR_ALPHA, GLASS_BAR_BORDER_ALPHA, TRACK_ALPHA } from './Progress.metrics';
import { glassOf, paneOf } from '../../../tokens/glass';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';
import { maybeOver, type PaintedRole, roleBannerLine, roleGradient, roleHalo, roleMark, roleWash } from '../../../tokens/role-paint';
import { layersHere } from '../../../tokens/words-on-fill';

/** The role a progress is drawn in, with the darker step its gradient ends at. */
export interface ProgressRole extends PaintedRole {
  dark?: string;
}

/**
 * What both renderers paint a progress with. The fill tells how far it got, so it is a mark, held on what lies around the
 * bar and on the track beside it; what is still empty is the role's tint.
 */
export const progressPaint = (theme: InkTheme, role: ProgressRole) => {
  const track = roleWash(role, TRACK_ALPHA);
  const on = [...layersHere(theme), maybeOver(track)];
  const held = (ink: string): string => inkFor(theme, { ink, on, as: 'nonText' });
  const fill = held(roleMark(theme, role));
  return {
    fill,
    track,
    run: roleGradient(90, `${fill} 0%`, `${held(role.dark ?? fill)} 100%`),
    glass: { fill: held(glassOf(paneOf(fill, GLASS_BAR_ALPHA))), line: roleBannerLine(role, GLASS_BAR_BORDER_ALPHA) },
    glow: (share: number): string => roleHalo(role, share),
  };
};
