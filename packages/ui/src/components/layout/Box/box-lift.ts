import type { Theme } from '@mui/material/styles/index.js';

import type { BoxLayout } from './box-layout';
import { BOX_LIFT } from './Box.metrics';
import { lengthCss } from './box-px-css';
import { MOTION } from './box-roles';

/** The shadow of a lifted box: the host theme's own, in place of the box's `shadow`. */
const liftShadow = (theme: Theme): string => theme.shadows[BOX_LIFT.elevation];

/** Where a ring over a box that can lift reads the shadow under it, at rest and lifted. */
const SHADOW_UNDER_RING = '--ui-box-shadow-under-ring';
/** A shadow that draws nothing: `none` is not one of a list. */
const NO_SHADOW = '0 0 transparent';

/**
 * A ring drawn over the shadow of a box that can lift. A ring is an animation
 * of the `box-shadow`, and the browser plays an animation again when its
 * keyframes change. So they name a property and only its value follows the
 * pointer: the ring goes on as it was. The box always writes the property, so
 * it never reads the one of a box around it.
 */
export function ringOverLift<S extends object>(ring: (under: string) => S, own: string | undefined, lifted: boolean, theme: Theme) {
  return { [SHADOW_UNDER_RING]: lifted ? liftShadow(theme) : (own ?? NO_SHADOW), ...ring(`var(${SHADOW_UNDER_RING})`) };
}

/**
 * `hover.lift` on the web, while the pointer is over the box. The rise is a
 * `transform`, so nothing around the box moves; for a person who asked for less
 * motion only the shadow is drawn. The strip under the box is the room it rose
 * from: a pointer resting on the box's last px is still over it, so the box does
 * not drop and rise again for as long as the pointer stays there. It is drawn
 * at the box's `scale` and the rise is not, so it is that much taller. A box
 * that scrolls has none, since there it would be room to scroll to.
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
        : { '&::after': { content: '""', position: 'absolute', top: '100%', left: 0, right: 0, height: lengthCss(theme, `px(${BOX_LIFT.rise / (scale ?? 1) + borderBottomWidth})`) } }),
    },
  };
}
