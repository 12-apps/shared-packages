import type { TextStyle, ViewStyle } from 'react-native';

import type { TabCount, TabsBaseProps, TabsVariant } from './Tabs.base';
import {
  COMPACT_TAB,
  COUNT_PILL,
  ENCLOSED_TAB,
  MUI_TAB,
  PILL_TAB,
  TAB_CLOSE,
  TAB_DIVIDER_ALPHA,
  TAB_INDICATOR,
  TAB_SIZES,
  UNDERLINE_TAB,
  type TabSizeMetrics,
} from './Tabs.metrics';
import { alpha, blend } from '../../../tokens/color';
import { DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY } from '../../../tokens/ink-over';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { holdContrast, inkOn } from '../../form/Button/Button.hover';
import { tintOf } from '../../../tokens/declared-role';
import { edgeOnSurfaces } from '../../../tokens/hold-contrast';
import { pageAround } from '../../../tokens/page-around';
import { discOnFill, roleAsText, roleInk, solidOnFill, solidRole } from '../../../tokens/palette-role';

/** The two ends a colour is stepped towards when its text would read under the theme's `contrast.text`. */
const INK_ENDS = { white: LIGHT_TEXT_PRIMARY, black: DARK_TEXT_PRIMARY };

/** The theme of the page, where this one stands on a gradient Card: the open enclosed tab and a count pill are papers of their own. */
const pageOf = (theme: UiTheme): UiTheme => pageAround(theme) ?? theme;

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
  /** The selected tab is a solid fill, so what sits on it takes the fill's ink. */
  solid: boolean;
  /** The selected tab is a piece of the page's own paper. */
  paper: boolean;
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
  const { main, hover } = solidRole(theme, theme.palette.primary);
  const { y, blur, opacity } = PILL_TAB.shadow;
  const frame: ViewStyle = {
    borderRadius: theme.spacing(PILL_TAB.radius),
    marginHorizontal: theme.spacing(PILL_TAB.mx),
  };
  if (!selected) return { ...frame, backgroundColor: pressed ? alpha(tintOf(theme.palette.primary), PILL_TAB.hoverWash) : 'transparent' };
  return {
    ...frame,
    backgroundColor: pressed ? hover : main,
    boxShadow: `0px ${y}px ${blur}px ${alpha(main, opacity)}`,
  };
}

/** An enclosed strip's line: the divider, held at `nonText` on grounds that are not the page (the web's `enclosedLine`). */
const enclosedLine = (theme: UiTheme): string =>
  theme.heldOn ? edgeOnSurfaces(inkOn(theme.palette.divider, theme.palette.background.paper), theme.heldOn, INK_ENDS, theme.contrast.nonText) : theme.palette.divider;

function enclosedTab(theme: UiTheme, { selected, pressed }: TabState): ViewStyle {
  const { action } = theme.palette;
  const radius = theme.spacing(ENCLOSED_TAB.radius);
  // The tokens as they are: the web resets their alpha to a half, which is a
  // mid grey in both modes and leaves the label under 4.5:1.
  const idle = pressed ? action.selected : action.hover;
  return {
    borderColor: enclosedLine(theme),
    borderWidth: 1,
    borderBottomWidth: 0,
    borderTopLeftRadius: radius,
    borderTopRightRadius: radius,
    marginHorizontal: theme.spacing(ENCLOSED_TAB.mx),
    // Over the list's own hairline, so the selected tab reads as open.
    marginBottom: -1,
    zIndex: selected ? 1 : 0,
    backgroundColor: selected ? pageOf(theme).palette.background.paper : idle,
  };
}

function variantTab(theme: UiTheme, variant: TabsVariant, state: TabState): ViewStyle {
  if (variant === 'pills') return pillTab(theme, state);
  if (variant === 'enclosed') return enclosedTab(theme, state);
  if (variant === 'default' && state.pressed) return { backgroundColor: theme.palette.action.hover };
  return {};
}

function selectedInk(theme: UiTheme, { variant, color }: TabsPaintArgs, { disabled, pressed }: TabState): string {
  const { palette } = theme;
  // These two name the selected ink themselves on the web, over MUI's disabled one.
  if (variant === 'pills') return solidRole(theme, palette.primary).contrastText;
  if (variant === 'underline') return roleInk(theme, palette.primary);
  if (disabled) return palette.text.disabled;
  if (variant === 'enclosed') return pageOf(theme).palette[color].main;
  // Pressed, the default tab lies on the hover wash.
  return pressed && variant === 'default' ? roleAsText(theme, palette[color]) : roleInk(theme, palette[color]);
}

function labelInk(theme: UiTheme, args: TabsPaintArgs, state: TabState): string {
  const { palette } = theme;
  const { selected, disabled, pressed } = state;
  if (selected) return selectedInk(theme, args, state);
  if (disabled) return palette.text.disabled;
  if (pressed && args.variant === 'underline') return roleInk(theme, palette.primary);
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
    ...(variant === 'enclosed' ? { borderBottomWidth: 1, borderBottomColor: enclosedLine(theme) } : {}),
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
    solid: variant === 'pills',
    paper: variant === 'enclosed',
    divider: ruled
      ? { borderRightWidth: 1, borderRightColor: alpha(theme.palette.divider, TAB_DIVIDER_ALPHA) }
      : null,
  };
}

/** A ground and the ink on it. */
export interface Look {
  ground: string;
  ink: string;
}

/** Text on a palette colour's own fill, at the theme's ratio: the look a native solid `Button` has at rest. */
export function solidLook(theme: UiTheme, role: UiPaletteColor): Look {
  const { main, contrastText } = solidRole(theme, role);
  return { ground: main, ink: contrastText };
}

/** The danger disc on a tab: on a selected pill (`onSolid`) it is held on that pill's own fill. */
export function dangerLook(theme: UiTheme, onSolid: boolean): Look {
  const { danger, primary } = theme.palette;
  if (!onSolid) return solidLook(theme, danger);
  const { main, contrastText } = solidOnFill(theme, danger, primary);
  return { ground: main, ink: contrastText };
}

/**
 * The count pill's ground and ink, by what the count asks for. The two washes
 * are laid on the paper here, so the pill reads the same on every tab: on a
 * selected pill the web's translucent ones let the brand colour through. There (`onSolid`) the disc shows on that pill's fill.
 */
export function countLook(theme: UiTheme, tone: NonNullable<TabCount['tone']>, onSolid = false): Look {
  if (tone === 'danger') return dangerLook(theme, onSolid);
  const { action, background, text, warning } = pageOf(theme).palette;
  const warned = tone === 'warning';
  const ground = warned ? blend(background.paper, tintOf(warning), COUNT_PILL.warningWash) : inkOn(action.selected, background.paper);
  const own = warned ? warning.dark : text.secondary;
  // `text.secondary` is translucent: laid on the ground first, or no step can move it.
  const seen = inkOn(own, ground);
  const held = holdContrast(seen, [ground], theme.contrast.text, INK_ENDS);
  const look = { ground, ink: held === seen ? own : held };
  return onSolid ? discOnFill(theme, look, theme.palette.primary) : look;
}

/** The close affordance: `onSolid` is on a selected pill, where a grey or a red glyph is lost in the fill. */
export function closeLook(theme: UiTheme, onSolid: boolean, pressed: boolean): Look {
  const { action, danger, primary } = theme.palette;
  const own = pressed ? danger.main : action.active;
  const ink = onSolid ? solidRole(theme, primary).contrastText : own;
  return { ground: pressed ? alpha(onSolid ? ink : tintOf(danger), TAB_CLOSE.hoverWash) : 'transparent', ink };
}
