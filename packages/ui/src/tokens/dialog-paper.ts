import { blend, isReadable } from './color';
import { ABSOLUTE_INK } from './absolute-ink.core';

/** How much white MUI lays over the paper of a dark `Dialog` (its elevation 24, `getOverlayAlpha`): the one place this is written. Ours paint their paper plain; a host's own MUI dialog still lifts it. */
export const DIALOG_LIFT = 0.165;

interface PaperTheme {
  palette: { mode?: string; background: { paper: string } };
  mode?: string;
}

/**
 * The paper a dialog stands on, on either renderer's theme: the card's, lifted in a dark theme as a host's own MUI dialog paints
 * it. It is the lightest paper a dark form may sit on. A paper that cannot be measured is returned as it is.
 */
export function dialogPaper(theme: PaperTheme): string {
  const { paper } = theme.palette.background;
  const isDark = (theme.mode ?? theme.palette.mode) === 'dark';
  return isDark && isReadable(paper) ? blend(paper, ABSOLUTE_INK.white, DIALOG_LIFT) : paper;
}
