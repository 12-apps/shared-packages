import { GLASS_BAR_ALPHA, GLASS_BAR_BORDER_ALPHA, TRACK_ALPHA } from './Progress.metrics';
import { glassOf } from '../../../tokens/glass';
import type { GroundedTheme } from '../../../tokens/page-grounds.core';
import { type PaintedRole, roleBannerLine, roleGradient, roleHalo, roleMark, roleWash } from '../../../tokens/role-paint';

/** The role a progress is drawn in, with the darker step its gradient ends at. */
export interface ProgressRole extends PaintedRole {
  dark?: string;
}

/** What both renderers paint a progress with. The fill tells how far it got, so it is a mark; what is still empty is the role's tint. */
export const progressPaint = (theme: GroundedTheme, role: ProgressRole) => {
  const fill = roleMark(theme, role);
  const end = roleMark(theme, { main: role.dark ?? role.main, ink: fill });
  return {
    fill,
    track: roleWash(role, TRACK_ALPHA),
    run: roleGradient(90, `${fill} 0%`, `${end} 100%`),
    glass: { fill: glassOf({ color: fill, share: GLASS_BAR_ALPHA }), line: roleBannerLine(role, GLASS_BAR_BORDER_ALPHA) },
    glow: (share: number): string => roleHalo(role, share),
  };
};
