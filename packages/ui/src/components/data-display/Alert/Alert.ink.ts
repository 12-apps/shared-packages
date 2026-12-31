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
 * tint is the same in all three, so nothing moves.
 */

/** The summary's class, so the pointer states can reach it without a test id. */
export const ALERT_DESCRIPTION_CLASS = 'alert-description';
/** The close button's. */
export const ALERT_CLOSE_CLASS = 'alert-close';

/** The parts that do not simply inherit the root's word ink, as selectors relative to the root. */
export interface InkParts {
  quiet: string;
  mark: string;
  close: string;
}

const ALERT_PARTS: InkParts = {
  quiet: `& .${ALERT_DESCRIPTION_CLASS}`,
  mark: '& > .MuiAlert-icon',
  close: `& .${ALERT_CLOSE_CLASS}`,
};

const inkStyles = (inks: NoticeInks, parts: InkParts): CSSObject => ({
  color: inks.word,
  [parts.quiet]: { color: inks.quiet },
  [parts.mark]: { color: inks.mark },
  [parts.close]: { color: inks.close },
});

/**
 * The inks of each state, spread into the root's blocks. The title and the children inherit the root's. `rest`
 * eases the parts on the box-shadow's own clock, so ink and tint arrive together; the press declares
 * `transition: none` for the reason the root's `:active` does: a click's `:active` is too short to ease into.
 * A `:hover` block declares no transition, ever (see `ACTIVE`).
 */
export function pointerInkStyles({ inks }: Pick<Notice, 'inks'>, parts: InkParts = ALERT_PARTS): Record<NoticeState, CSSObject> {
  const all = `${parts.quiet}, ${parts.mark}, ${parts.close}`;
  return {
    rest: { ...inkStyles(inks.rest, parts), [all]: { transition: `color ${seconds(ACTIVE.ms)} ${ALERT_EASING}` } },
    hover: inkStyles(inks.hover, parts),
    press: { ...inkStyles(inks.press, parts), [all]: { transition: 'none' } },
  };
}
