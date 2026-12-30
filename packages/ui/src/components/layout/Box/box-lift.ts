import type { Theme } from '@mui/material/styles/index.js';

import type { BoxLayout } from './box-layout';
import { BOX_LIFT } from './Box.metrics';
import { lengthCss } from './box-px-css';
import { MOTION } from './box-roles';

/** The shadow of a lifted box: the host theme's own, in place of the box's `shadow`. */
export const liftShadow = (theme: Theme): string => theme.shadows[BOX_LIFT.elevation];

/**
 * `hover.lift` on the web, while the pointer is over the box. The rise is a
 * `transform`, so nothing around the box moves; for a person who asked for less
 * motion only the shadow is drawn. The strip under the box is the room it rose
 * from: a pointer resting on the box's last px is still over it, so the box does
 * not drop and rise again for as long as the pointer stays there. A box that
 * scrolls has none, since there it would be room to scroll to.
 */
export function liftSx(lifted: boolean, scrolls: boolean, { scale, borderWidth, borderBottomWidth = borderWidth ?? 0 }: BoxLayout, theme: Theme) {
  if (!lifted) return false;
  const rise = `translateY(${lengthCss(theme, `px(${-BOX_LIFT.rise})`)})`;
  return {
    boxShadow: liftShadow(theme),
    [MOTION]: {
      transform: scale === undefined ? rise : `${rise} scale(${scale})`,
      ...(scrolls
        ? {}
        : { '&::after': { content: '""', position: 'absolute', top: '100%', left: 0, right: 0, height: lengthCss(theme, `px(${BOX_LIFT.rise + borderBottomWidth})`) } }),
    },
  };
}
