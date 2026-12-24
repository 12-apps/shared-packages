import { blend, lighten } from '../../../tokens/color';
import { holdContrast, worstRatio } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import { surfaceAround } from '../../../tokens/page-around';
import { onGrounds, roleInk } from '../../../tokens/palette-role';
import type { UiTheme } from '../../../tokens/theme';

/** MUI's white overlay at a dialog's elevation (24), the lightest paper a dark form sits on. */
const DIALOG_OVERLAY = 0.165;
const TRIES = 50;

/**
 * The danger hue as a form's label and message write it: `Form.ink.ts` for a
 * `UiTheme`. The palette's own on light; on dark, lifted towards white by the
 * least that reads at the theme's `contrast.text` on a dialog, and held on the grounds a theme states or a filled Box.
 * `Form.ink.renderers.test.ts` holds the two equal.
 */
export function errorTextInk(theme: UiTheme): string {
  const { mode, palette, contrast } = theme;
  const held = onGrounds(theme);
  if (held.heldOn) return roleInk(held, held.palette.danger);
  const { main } = palette.danger;
  if (mode === 'light') return main;
  try {
    const around = surfaceAround(theme);
    if (around) return holdContrast(main, around.grounds, contrast.text, ABSOLUTE_INK);
    const ground = blend(palette.background.paper, '#fff', DIALOG_OVERLAY);
    const lifts = Array.from({ length: TRIES }, (_, step) => (step === 0 ? main : lighten(main, step / TRIES)));
    return lifts.find((ink) => worstRatio(ink, [ground], contrast.text) >= contrast.text) ?? lighten(main, 1);
  } catch {
    // A colour the parser cannot read is drawn as the host wrote it.
    return main;
  }
}
