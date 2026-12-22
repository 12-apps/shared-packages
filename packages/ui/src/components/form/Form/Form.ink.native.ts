import { blend, getContrastRatio, lighten } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';

/** What the web's `errorTextInk` aims for: AA for text, plus what a rounded luminance can hide. */
const TARGET_CONTRAST = 4.55;
/** MUI's white overlay at a dialog's elevation (24), the lightest paper a dark form sits on. */
const DIALOG_OVERLAY = 0.165;
const TRIES = 50;

/**
 * The danger hue as a form's label and message write it: `Form.ink.ts` for a
 * `UiTheme`. The palette's own on light; on dark, lifted towards white by the
 * least that reads on a dialog. `Form.ink.renderers.test.ts` holds the two equal.
 */
export function errorTextInk({ mode, palette }: UiTheme): string {
  const { main } = palette.danger;
  if (mode === 'light') return main;
  try {
    const ground = blend(palette.background.paper, '#fff', DIALOG_OVERLAY);
    const lifts = Array.from({ length: TRIES }, (_, step) => (step === 0 ? main : lighten(main, step / TRIES)));
    return lifts.find((ink) => getContrastRatio(ink, ground) >= TARGET_CONTRAST) ?? lighten(main, 1);
  } catch {
    // A colour the parser cannot read is drawn as the host wrote it.
    return main;
  }
}
