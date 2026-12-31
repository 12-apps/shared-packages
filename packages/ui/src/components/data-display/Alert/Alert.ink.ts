import type { CSSObject } from '@mui/material/styles/index.js';

import type { Notice, NoticeInks, NoticeState } from '../../../tokens/notice';

import { ACTIVE, ALERT_EASING, seconds } from './Alert.metrics';

/**
 * THE INK HALF OF THE POINTER STATES (FUT-4506, FUT-8233).
 *
 * The hover and press tint (`pointerShadow` in `Alert.tsx`) moves the SURFACE toward an absolute, the side
 * the ink is on for every surface that tracks the mode, so the gap the message is read across closed under
 * the pointer: a summary at 4.71:1 idle fell to 3.17:1 pressed. The theme's calculation answers with an ink
 * for each state (`Notice.inks`), and these rules put each one on its part. An ink that still reads under the
 * tint is the same in all three, and its state writes no rule: a host's own ink on the root is not taken back under a pointer.
 */

/** The summary's class. */
export const ALERT_DESCRIPTION_CLASS = 'alert-description';
/** The close button's. */
export const ALERT_CLOSE_CLASS = 'alert-close';

/** The parts that do not simply inherit the root's word ink, as selectors relative to the root. */
export interface InkParts {
  mark: string;
  close: string;
}

const ALERT_PARTS: InkParts = {
  mark: '& > .MuiAlert-icon',
  close: `& .${ALERT_CLOSE_CLASS}`,
};

/** The inks of one state, but for the parts `drawn` in the same one in every other state: those are left as they are. */
const inkStyles = (inks: NoticeInks, parts: InkParts, drawn: readonly NoticeInks[] = []): CSSObject => {
  const moves = (part: keyof NoticeInks): boolean => drawn.length === 0 || drawn.some((other) => other[part] !== inks[part]);
  return {
    ...(moves('word') && { color: inks.word }),
    ...(moves('mark') && { [parts.mark]: { color: inks.mark } }),
    ...(moves('close') && { [parts.close]: { color: inks.close } }),
  };
};

/**
 * The inks of each state, spread into the root's blocks. The title, the description and the children inherit the root's.
 * `rest` eases the parts on the box-shadow's own clock, so ink and tint arrive together; the press declares
 * `transition: none` for the reason the root's `:active` does: a click's `:active` is too short to ease into.
 * A `:hover` block declares no transition, ever (see `ACTIVE`).
 */
export function pointerInkStyles({ inks }: Pick<Notice, 'inks'>, parts: InkParts = ALERT_PARTS): Record<NoticeState, CSSObject> {
  const all = `${parts.mark}, ${parts.close}`;
  return {
    rest: { ...inkStyles(inks.rest, parts), [all]: { transition: `color ${seconds(ACTIVE.ms)} ${ALERT_EASING}` } },
    hover: inkStyles(inks.hover, parts, [inks.rest]),
    press: { ...inkStyles(inks.press, parts, [inks.rest, inks.hover]), [all]: { transition: 'none' } },
  };
}
