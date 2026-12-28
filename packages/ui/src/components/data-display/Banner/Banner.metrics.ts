/**
 * The numbers both renderers read (FUT-6984, FUT-6973).
 */

/** Below this width the banner stacks: the sentence, then the actions, then the X (MUI's `sm`). */
export const BANNER_STACK_BELOW = 600;

/** Every control (an action, the X) is at least this tall and the X this wide: the shared tap floor (40px). */
export { TAP_FLOOR_PX as BANNER_CONTROL_MIN } from '../../../platform/tap-reach';

/** Padding, gap and radius, in spacing units: MUI's `spacing(1.5, 2)`, `spacing(1.5)` and `spacing(1)`. */
export const BANNER_PADDING_Y_UNITS = 1.5;
export const BANNER_PADDING_X_UNITS = 2;
export const BANNER_GAP_UNITS = 1.5;
export const BANNER_STACKED_GAP_UNITS = 1;
export const BANNER_RADIUS_UNITS = 1;

/** The wash and the hairline: the variant's hue at these alphas. */
export const BANNER_WASH_ALPHA = 0.1;
export const BANNER_BORDER_ALPHA = 0.2;

/** Type: the title at 16/1.4 semibold, the message at 14/1.5 at 0.9 opacity, an action label at 13 medium. */
export const BANNER_TITLE = { fontSize: 16, lineHeight: 1.4, fontWeight: 600 } as const;
export const BANNER_MESSAGE = { fontSize: 14, lineHeight: 1.5, opacity: 0.9 } as const;
export const BANNER_ACTION_FONT_SIZE = 13;
export const BANNER_ICON_SIZE = 20;
/** The X's glyph: MUI's `fontSize="small"`. */
export const BANNER_CLOSE_ICON_SIZE = 20;
/** The X at rest; 1 while pressed or focused. */
export const BANNER_CLOSE_OPACITY = 0.7;

/** Warnings and criticals interrupt the screen reader; the rest are announced politely when it next pauses. */
export function bannerAnnouncement(variant: 'info' | 'success' | 'warning' | 'critical'): {
  role: 'alert' | 'status';
  live: 'assertive' | 'polite';
} {
  return {
    role: variant === 'warning' || variant === 'critical' ? 'alert' : 'status',
    live: variant === 'critical' ? 'assertive' : 'polite',
  };
}

export const bannerTestId = (base: string | undefined, suffix: string): string =>
  base ? `${base}-${suffix}` : `banner-${suffix}`;
