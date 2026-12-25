/** The numbers both `HeaderButton` renderers draw with. */
export const HEADER_BUTTON_COLLAPSE_BELOW = 'md' as const;
/** Between the icon and the label: `theme.spacing` units. */
export const HEADER_BUTTON_GAP_UNITS = 0.75;
export const HEADER_BUTTON_FONT_SIZE = 16;
/** Side padding, in `theme.spacing` units: icon alone, then with its label. */
export const HEADER_BUTTON_PADDING_UNITS = { collapsed: 1, expanded: 2 } as const;
/** The smallest touch target on a phone (docs RESPONSIVE §4.2), used natively. */
export { TAP_FLOOR_PX as HEADER_BUTTON_MIN_TAP } from '../../../platform/tap-reach';
/** MUI's `action.disabledOpacity`: how a disabled button's icon fades natively, where no glyph takes its ink. */
export const HEADER_BUTTON_DISABLED_ICON_OPACITY = 0.38;
