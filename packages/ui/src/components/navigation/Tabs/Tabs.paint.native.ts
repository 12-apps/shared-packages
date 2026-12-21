import type { TextStyle, ViewStyle } from 'react-native';

import type { TabCount, TabsBaseProps, TabsVariant } from './Tabs.base';
import {
  COMPACT_TAB,
  COUNT_PILL,
  ENCLOSED_TAB,
  MUI_TAB,
  PILL_TAB,
  TAB_DIVIDER_ALPHA,
  TAB_INDICATOR,
  TAB_SIZES,
  UNDERLINE_TAB,
  type TabSizeMetrics,
} from './Tabs.metrics';
import { alpha } from '../../../tokens/color';
import type { UiTheme } from '../../../tokens/theme';

/** What one tab is, when it is drawn. */
export interface TabState {
  selected: boolean;
  disabled: boolean;
  pressed: boolean;
}

export interface TabsPaint {
  /** The row (or the column) of tabs. */
  list: ViewStyle;
  tab: (state: TabState) => ViewStyle;
  label: (state: TabState) => TextStyle;
  /** The selected tab's bar; `null` where the variant marks the tab another way. */
  indicator: ViewStyle | null;
  /** The rule after a tab that has another after it. */
  divider: ViewStyle | null;
}

export interface TabsPaintArgs
  extends Required<Pick<TabsBaseProps, 'variant' | 'size' | 'density' | 'color' | 'orientation'>>,
    Pick<TabsBaseProps, 'showDividers' | 'indicatorColor'> {
  scrollable: boolean;
  centered: boolean;
  /** The strip's own width once laid out: a scrolling tab is never wider than it. */
  viewportWidth: number | undefined;
}

const sizeOf = ({ size, density }: TabsPaintArgs): TabSizeMetrics => {
  const own = size === 'sm' || size === 'lg' ? TAB_SIZES[size] : MUI_TAB;
  return density === 'compact' ? { ...own, ...COMPACT_TAB } : own;
};

/** A tab's box before its variant dresses it: MUI's own `Tab`, at this size. */
function tabBox(theme: UiTheme, args: TabsPaintArgs): ViewStyle {
  const { variant, density, orientation, scrollable, viewportWidth } = args;
  const size = sizeOf(args);
  const underline = variant === 'underline';
  const py = underline && density !== 'compact' ? UNDERLINE_TAB.py : size.py;
  return {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: size.minHeight,
    minWidth: underline || variant === 'pills' ? undefined : MUI_TAB.minWidth,
    maxWidth: Math.min(MUI_TAB.maxWidth, viewportWidth ?? MUI_TAB.maxWidth),
    paddingVertical: theme.spacing(py),
    paddingHorizontal: theme.spacing(underline ? UNDERLINE_TAB.px : size.px),
    // A row that does not scroll gives its labels less room, and they wrap; the
    // web keeps every tab at its own width and clips the row.
    flexShrink: scrollable || orientation === 'vertical' ? 0 : 1,
  };
}

function pillTab(theme: UiTheme, { selected, pressed }: TabState): ViewStyle {
  const { main, dark } = theme.palette.primary;
  const { y, blur, opacity } = PILL_TAB.shadow;
  const frame: ViewStyle = {
    borderRadius: theme.spacing(PILL_TAB.radius),
    marginHorizontal: theme.spacing(PILL_TAB.mx),
  };
  if (!selected) return { ...frame, backgroundColor: pressed ? alpha(main, PILL_TAB.hoverWash) : 'transparent' };
  return {
    ...frame,
    backgroundColor: pressed ? dark : main,
    boxShadow: `0px ${y}px ${blur}px ${alpha(main, opacity)}`,
  };
}

function enclosedTab(theme: UiTheme, { selected, pressed }: TabState): ViewStyle {
  const { action, background, divider } = theme.palette;
  const radius = theme.spacing(ENCLOSED_TAB.radius);
  return {
    borderColor: divider,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
    marginHorizontal: theme.spacing(ENCLOSED_TAB.mx),
    // Over the list's own hairline, so the selected tab reads as open.
    marginBottom: -1,
    zIndex: selected ? 1 : 0,
    backgroundColor: selected
      ? background.paper
      : alpha(action.hover, pressed ? ENCLOSED_TAB.hoverGround : ENCLOSED_TAB.ground),
  };
}

function variantTab(theme: UiTheme, variant: TabsVariant, state: TabState): ViewStyle {
  if (variant === 'pills') return pillTab(theme, state);
  if (variant === 'enclosed') return enclosedTab(theme, state);
  if (variant === 'default' && state.pressed) return { backgroundColor: theme.palette.action.hover };
  return {};
}

function labelInk(theme: UiTheme, { variant, color }: TabsPaintArgs, state: TabState): string {
  const { palette } = theme;
  const { selected, disabled, pressed } = state;
  // These two name the selected ink themselves on the web, over MUI's disabled one.
  if (selected && variant === 'pills') return palette.primary.contrastText;
  if (selected && variant === 'underline') return palette.primary.main;
  if (disabled) return palette.text.disabled;
  if (selected) return palette[color].main;
  if (pressed && variant === 'underline') return palette.primary.main;
  return palette.text.secondary;
}

function indicatorOf(theme: UiTheme, args: TabsPaintArgs): ViewStyle | null {
  const { variant, orientation, indicatorColor } = args;
  if (variant === 'pills' || variant === 'enclosed') return null;
  const { height, radius } = TAB_INDICATOR[variant];
  const bar: ViewStyle = {
    position: 'absolute',
    right: 0,
    bottom: 0,
    backgroundColor: indicatorColor ?? theme.palette.primary.main,
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
    ...(variant === 'underline' ? { borderRadius: radius } : {}),
  };
  if (orientation === 'vertical') return { ...bar, top: 0, width: TAB_INDICATOR.verticalWidth };
  return { ...bar, left: 0, height };
}

function listOf(theme: UiTheme, { variant, orientation, centered, scrollable }: TabsPaintArgs): ViewStyle {
  return {
    flexDirection: orientation === 'vertical' ? 'column' : 'row',
    ...(centered && !scrollable ? { justifyContent: 'center' } : {}),
    ...(variant === 'underline' ? { gap: theme.spacing(UNDERLINE_TAB.gap) } : {}),
    ...(variant === 'enclosed' ? { borderBottomWidth: 1, borderBottomColor: theme.palette.divider } : {}),
  };
}

/** Everything a strip is painted with, for these props. */
export function tabsPaint(theme: UiTheme, args: TabsPaintArgs): TabsPaint {
  const { variant, showDividers } = args;
  const box = tabBox(theme, args);
  const { fontSize } = sizeOf(args);
  const ruled = showDividers === true && variant !== 'enclosed' && variant !== 'pills';
  return {
    list: listOf(theme, args),
    tab: (state) => ({ ...box, ...variantTab(theme, variant, state) }),
    label: (state) => ({
      flexShrink: 1,
      textAlign: 'center',
      fontFamily: theme.typography.fontFamily,
      fontSize,
      lineHeight: fontSize * MUI_TAB.lineHeight,
      letterSpacing: fontSize * MUI_TAB.letterSpacingEm,
      fontWeight: variant === 'underline' && state.selected ? UNDERLINE_TAB.selectedWeight : MUI_TAB.fontWeight,
      color: labelInk(theme, args, state),
    }),
    indicator: indicatorOf(theme, args),
    divider: ruled
      ? { borderRightWidth: 1, borderRightColor: alpha(theme.palette.divider, TAB_DIVIDER_ALPHA) }
      : null,
  };
}

/** The count pill's ground and ink, by what the count asks for. */
export function countLook(theme: UiTheme, tone: NonNullable<TabCount['tone']>): { ground: string; ink: string } {
  const { action, danger, text, warning } = theme.palette;
  if (tone === 'danger') return { ground: danger.main, ink: danger.contrastText };
  if (tone === 'warning') return { ground: alpha(warning.main, COUNT_PILL.warningWash), ink: warning.dark };
  return { ground: action.selected, ink: text.secondary };
}
