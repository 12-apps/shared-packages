import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { APP_FRAME_XXS } from '../../layout/AppFrame/AppFrame.metrics';
import { BUTTON_LINE_HEIGHT } from '../Button/Button.metrics';

/** The numbers both `HeaderButton` renderers draw with. */
export const HEADER_BUTTON_COLLAPSE_BELOW = 'md' as const;
/** Between the icon and the label: `theme.spacing` units. */
export const HEADER_BUTTON_GAP_UNITS = 0.75;
export const HEADER_BUTTON_FONT_SIZE = 16;
/** Side padding, in `theme.spacing` units: icon alone, then with its label. */
export const HEADER_BUTTON_PADDING_UNITS = { collapsed: 1, expanded: 2 } as const;
/**
 * THE HEADER-CONTROL SIZE (FUT-8746): how tall every control in a header bar is,
 * and how big the glyph inside it is drawn, in design px. A header's buttons, its
 * switchers and its icon-only controls read this one value, so they share an edge.
 *
 * 44 holds a 22px glyph with air around it and is a full touch target. On the
 * narrowest phones (`xxs`, {@link HEADER_CONTROL_XXS_MAX_WIDTH} px and below) the
 * glyph goes down to 20 and the box to the tap floor, 40: the floor for a target
 * on a phone, so the box goes no lower there.
 */
export const HEADER_CONTROL = {
  size: 44,
  glyph: 22,
  xxs: { size: TAP_FLOOR_PX, glyph: 20 },
} as const;

/**
 * The native button's floor, on every width: {@link HEADER_CONTROL}'s `xxs` size,
 * the smallest touch target on a phone (docs RESPONSIVE §4.2). Above `xxs` the
 * native button keeps this 40 where the token says 44, as it did before the token.
 */
export const HEADER_BUTTON_MIN_TAP = HEADER_CONTROL.xxs.size;

/** `theme.spacing(1)` at the default density, px (`tokens/density.core`). */
const DEFAULT_SPACING_UNIT_PX = 8;

/** The widest viewport that gets the `xxs` rung of {@link HEADER_CONTROL}, px: the shell's own. */
export const HEADER_CONTROL_XXS_MAX_WIDTH = APP_FRAME_XXS.maxWidth;

/** One rung of {@link HEADER_CONTROL}: the control's size and its glyph's, px. */
export interface HeaderControlRung {
  size: number;
  glyph: number;
}

/** The rung above `xxs`: the token's own size and glyph. */
const WIDE_RUNG: HeaderControlRung = { size: HEADER_CONTROL.size, glyph: HEADER_CONTROL.glyph };

/** The rung of {@link HEADER_CONTROL} a viewport `width` px wide draws. */
export function headerControlAt(width: number): HeaderControlRung {
  return width <= HEADER_CONTROL_XXS_MAX_WIDTH ? HEADER_CONTROL.xxs : WIDE_RUNG;
}

/**
 * The web button's padding above and below its label, in `theme.spacing` units:
 * what is left of {@link HEADER_CONTROL}'s size around one 16px line, at the
 * theme's default unit. It stays in spacing units so a density mode moves it.
 * Below md the label is hidden and the button is this padding around its icon:
 * 40 with a 24px icon, where the token says 44 above `xxs` (FUT-8746).
 */
export const HEADER_BUTTON_PADDING_Y_UNITS = (HEADER_CONTROL.size - HEADER_BUTTON_FONT_SIZE * BUTTON_LINE_HEIGHT) / 2 / DEFAULT_SPACING_UNIT_PX;
/** MUI's `action.disabledOpacity`: how a disabled button's icon fades natively, where no glyph takes its ink. */
export const HEADER_BUTTON_DISABLED_ICON_OPACITY = 0.38;
