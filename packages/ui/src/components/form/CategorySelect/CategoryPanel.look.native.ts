import type { TextStyle, ViewStyle } from 'react-native';

import { TOUCH, type PressState, accent, accentInk, capsStyle, focusOutline, mutedOnTray, px, reachPast, ring, type, wash } from './CategorySelect.look.native';
import { ACCENT_ALPHA, CHIP, EMPTY, FOOTER, METRICS, PANEL_HEAD, PANEL_SHADOW, PINNED, SHEET } from './CategorySelect.metrics';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { PANEL_SHADOW_INK } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import { dialogLook } from '../../feedback/Dialog/Dialog.look.native';

/** What the native panel paints round its list: the surface, the head, the picked chips, the footer. */

// The surface ---------------------------------------------------------------

const SHEET_MAX_HEIGHT = '88%';

/** The bottom sheet's place in the window, and its paper. */
export function sheetLook(theme: UiTheme): { overlay: ViewStyle; paper: ViewStyle } {
  const base = dialogLook(theme, {
    variant: 'sheet',
    size: 'md',
    borderRadius: 'lg',
    glass: false,
    glow: false,
    pulse: false,
  });
  const corner = px(theme, SHEET.radius);
  return {
    overlay: { ...base.overlay, paddingTop: 0 },
    paper: {
      ...base.paper,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderStyle: 'solid',
      borderColor: theme.palette.divider,
      borderTopLeftRadius: corner,
      borderTopRightRadius: corner,
      maxHeight: SHEET_MAX_HEIGHT,
      paddingTop: px(theme, SHEET.paddingTop),
    },
  };
}

export const gripStyle = (theme: UiTheme): ViewStyle => ({
  position: 'absolute',
  top: px(theme, SHEET.handleTop),
  alignSelf: 'center',
  width: px(theme, SHEET.handleWidth),
  height: px(theme, SHEET.handleHeight),
  borderRadius: px(theme, SHEET.handleRadius),
  backgroundColor: theme.palette.divider,
});

/** The floating panel's paper, no wider and no taller than the room it is given. */
export function panelStyle(theme: UiTheme, room: { width: number; height: number }): ViewStyle {
  const { near, far } = PANEL_SHADOW;
  return {
    width: Math.min(px(theme, METRICS.panelWidthPx), room.width),
    maxHeight: room.height,
    backgroundColor: theme.palette.background.paper,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: theme.palette.divider,
    borderRadius: px(theme, METRICS.panelRadiusPx),
    overflow: 'hidden',
    boxShadow: [
      {
        offsetX: near.x,
        offsetY: px(theme, near.y),
        blurRadius: px(theme, near.blur),
        spreadDistance: 0,
        color: alpha(PANEL_SHADOW_INK, near.alpha),
      },
      {
        offsetX: far.x,
        offsetY: px(theme, far.y),
        blurRadius: px(theme, far.blur),
        spreadDistance: px(theme, far.spread),
        color: alpha(PANEL_SHADOW_INK, far.alpha),
      },
    ],
  };
}

// The head ------------------------------------------------------------------

/** Over the quick actions it ends with them: their press takes the room of the foot's padding. */
export const headStyle = (theme: UiTheme, sheet: boolean, single: boolean): ViewStyle => ({
  flexShrink: 0,
  paddingTop: px(theme, sheet ? PANEL_HEAD.sheetPaddingTop : PANEL_HEAD.paddingTop),
  paddingHorizontal: px(theme, PANEL_HEAD.paddingX),
  paddingBottom: single ? px(theme, PANEL_HEAD.paddingBottom) : 0,
  borderBottomWidth: 1,
  borderStyle: 'solid',
  borderBottomColor: theme.palette.divider,
});

/** The search field's own px, which the web writes beside its markup. */
const SEARCH = { fontSize: 13, paddingLeft: 32, paddingRight: 30, glyph: 15, glyphInset: 10, clear: 20, clearInset: 7 };

export const searchGlyphSize = (theme: UiTheme): number => px(theme, SEARCH.glyph);

/** The magnifier lies over the field, so the whole box takes the tap. */
export const searchGlyphStyle = (theme: UiTheme): ViewStyle => ({
  position: 'absolute',
  left: px(theme, SEARCH.glyphInset),
  zIndex: 1,
  opacity: 0.55,
  pointerEvents: 'none',
});

export function searchFieldStyle(theme: UiTheme, focused: boolean): TextStyle {
  const { background, divider, primary, text } = theme.palette;
  return {
    ...type(theme, SEARCH.fontSize, text.primary),
    width: '100%',
    minHeight: fieldHeightPx(theme.fieldHeight),
    paddingVertical: 0,
    paddingLeft: px(theme, SEARCH.paddingLeft),
    paddingRight: px(theme, SEARCH.paddingRight),
    borderWidth: FIELD_BORDER_WIDTH,
    borderStyle: 'solid',
    borderColor: focused ? primary.main : resolveFieldEdge(divider, background.paper, theme.contrast.nonText),
    borderRadius: theme.radius.field,
    backgroundColor: background.paper,
    ...(focused ? ring(theme, ACCENT_ALPHA.ring) : {}),
    // A browser's own focus ring is `outline-style: auto`, which ignores a
    // width of 0: naming a style is what turns it off.
    outlineStyle: 'solid',
    outlineWidth: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  };
}

export const searchClearStyle = (theme: UiTheme): ViewStyle => ({
  position: 'absolute',
  right: 0,
  zIndex: 1,
  width: TOUCH,
  height: TOUCH,
  paddingRight: px(theme, SEARCH.clearInset),
  alignItems: 'flex-end',
  justifyContent: 'center',
  outlineStyle: 'solid',
  outlineWidth: 0,
});

export const searchClearPictureStyle = (theme: UiTheme, state: PressState): ViewStyle => ({
  width: px(theme, SEARCH.clear),
  height: px(theme, SEARCH.clear),
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: px(theme, SEARCH.clear) / 2,
  backgroundColor: state.pressed ? theme.palette.divider : theme.palette.action.selected,
  ...focusOutline(theme, state.focused),
});

export const quickRowStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  columnGap: px(theme, 10),
});

/** A finger's height under the search field, never over it. */
export const quickActionStyle: ViewStyle = { minHeight: TOUCH, justifyContent: 'center', outlineWidth: 0 };

export const quickTextStyle = (theme: UiTheme, state: PressState & { disabled: boolean }): TextStyle => ({
  ...type(theme, 12, state.disabled ? theme.palette.text.disabled : theme.palette.primary.main),
  fontWeight: '600',
  textDecorationLine: state.pressed || state.focused ? 'underline' : 'none',
});

/** Into the gap on each side of the dot, and no further. */
export const QUICK_REACH = { left: 4, right: 4 };

export const quickDotStyle = (theme: UiTheme): TextStyle => type(theme, 12, theme.palette.divider);

// Between the head and the footer -------------------------------------------

/** It takes all of what a short room is missing, and cuts what still does not fit, so the foot stays in. */
export const bodyStyle: ViewStyle = { flexShrink: 1, minHeight: 0, overflow: 'hidden' };

/**
 * The tray at its shortest: its label over one line of a chip. `fontScale` is
 * the reader's own text size, which grows the words and not the space round them.
 */
export function trayFloor(theme: UiTheme, fontScale: number): number {
  const label = px(theme, PINNED.labelFontSize) * (fontScale * 1.4 - 0.4);
  const line = Math.max(px(theme, CHIP.removeSize), px(theme, CHIP.fontSize) * 1.2 * fontScale);
  const chip = line + 2 * px(theme, CHIP.paddingY) + 2;
  return 2 * px(theme, PINNED.paddingY) + label + px(theme, PINNED.labelMarginBottom) + chip + 1;
}

/**
 * Stands in for a tray that has no room, as tall as the tray and the row it
 * needs, and gives way before anything else. So the body measures that much
 * again as soon as the room is there, however short the list is.
 */
export const trayGapStyle = (height: number): ViewStyle => ({ height, flexShrink: 1_000_000 });

/**
 * It gives way once the list is down to one row. Its vertical padding is its
 * children's: a box is never shorter than its own.
 */
export const trayStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 1,
  minHeight: 0,
  overflow: 'hidden',
  paddingHorizontal: px(theme, PINNED.paddingX),
  borderBottomWidth: 1,
  borderStyle: 'solid',
  borderBottomColor: theme.palette.divider,
  backgroundColor: wash(theme, ACCENT_ALPHA.pinnedTray),
});

export const trayLabelStyle = (theme: UiTheme): TextStyle => ({
  ...capsStyle(theme, PINNED.labelFontSize, PINNED.labelLetterSpacingEm),
  color: mutedOnTray(theme),
  flexShrink: 0,
  paddingTop: px(theme, PINNED.paddingY),
});

export const trayScrollStyle = (theme: UiTheme): ViewStyle => ({
  flexGrow: 0,
  marginTop: px(theme, PINNED.labelMarginBottom),
  marginBottom: px(theme, PINNED.paddingY),
  maxHeight: px(theme, PINNED.chipsMaxHeight),
});

export const chipWrapStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: px(theme, PINNED.chipGap),
});

/** A chip in its tray, at rest and under its pressed remove button. */
const CHIP_WASHES = [
  [ACCENT_ALPHA.pinnedTray, ACCENT_ALPHA.soft],
  [ACCENT_ALPHA.pinnedTray, ACCENT_ALPHA.soft, ACCENT_ALPHA.chipRemoveHover],
];

export const chipInk = (theme: UiTheme): string => accentInk(theme, CHIP_WASHES);

export const chipStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  maxWidth: '100%',
  gap: px(theme, CHIP.gap),
  paddingVertical: px(theme, CHIP.paddingY),
  paddingLeft: px(theme, CHIP.paddingStart),
  paddingRight: px(theme, CHIP.paddingEnd),
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: accent(theme, ACCENT_ALPHA.edge),
  borderRadius: px(theme, CHIP.radius),
  backgroundColor: wash(theme, ACCENT_ALPHA.soft),
});

/** It wraps inside the chip, a word longer than the chip too. */
export const chipTextStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, CHIP.fontSize, chipInk(theme)),
  flexShrink: 1,
  minWidth: 0,
});

export const chipRemoveSize = (theme: UiTheme): number => px(theme, CHIP.removeSize);

/**
 * It reaches over the chip's own words and half the gap round it, so two chips
 * never answer the same finger.
 */
export const chipRemoveStyle = (theme: UiTheme): ViewStyle => {
  const halfGap = px(theme, PINNED.chipGap) / 2;
  return {
    position: 'absolute',
    top: -halfGap,
    bottom: -halfGap,
    right: -halfGap,
    width: TOUCH,
    maxWidth: '100%',
    paddingRight: halfGap + px(theme, CHIP.paddingEnd),
    alignItems: 'flex-end',
    justifyContent: 'center',
    outlineStyle: 'solid',
    outlineWidth: 0,
  };
};

export const chipRemovePictureStyle = (theme: UiTheme, state: PressState): ViewStyle => ({
  width: chipRemoveSize(theme),
  height: chipRemoveSize(theme),
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: px(theme, CHIP.removeRadius),
  backgroundColor: state.pressed ? wash(theme, ACCENT_ALPHA.chipRemoveHover) : 'transparent',
  opacity: state.pressed || state.focused ? 1 : CHIP.removeOpacity,
  ...focusOutline(theme, state.focused),
});

// The two messages and the footer -------------------------------------------

export const emptyStyle = (theme: UiTheme): ViewStyle => ({
  alignItems: 'center',
  paddingVertical: px(theme, EMPTY.paddingY),
  paddingHorizontal: px(theme, EMPTY.paddingX),
});

export const emptyTitleStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, EMPTY.titleFontSize, theme.palette.text.primary),
  fontWeight: '700',
  textAlign: 'center',
  maxWidth: '100%',
  marginBottom: px(theme, EMPTY.titleMarginBottom),
});

export const emptyBodyStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, EMPTY.bodyFontSize, theme.palette.text.secondary),
  lineHeight: px(theme, EMPTY.bodyFontSize) * EMPTY.bodyLineHeight,
  textAlign: 'center',
  marginBottom: px(theme, EMPTY.bodyMarginBottom),
});

export const buttonRowStyle = (theme: UiTheme): ViewStyle => ({
  alignSelf: 'stretch',
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: px(theme, 6),
});

/** The width a message's button wraps its label in. */
export const messageButtonStyle: ViewStyle = { maxWidth: '100%' };

/** `safeBottom`: the part of the window's foot the system draws over. */
export const footerStyle = (theme: UiTheme, safeBottom: number): ViewStyle => ({
  flexDirection: 'row',
  flexShrink: 0,
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: px(theme, FOOTER.gap),
  paddingVertical: px(theme, FOOTER.paddingY),
  paddingHorizontal: px(theme, FOOTER.paddingX),
  paddingBottom: px(theme, FOOTER.paddingY) + safeBottom,
  borderTopWidth: 1,
  borderStyle: 'solid',
  borderTopColor: theme.palette.divider,
  backgroundColor: theme.palette.action.hover,
});

export const footerHintStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, 12, theme.palette.text.secondary),
  flexShrink: 1,
});

/** The buttons at the footer's end, one beside the other. */
export const footerEndStyle = (theme: UiTheme): ViewStyle => ({ flexDirection: 'row', flexShrink: 0, gap: px(theme, 6) });

const footerButtonHeight = (theme: UiTheme, sheet: boolean): number =>
  px(theme, sheet ? METRICS.sheetFooterButtonPx : METRICS.footerButtonPx);

export const footerButtonStyle = (theme: UiTheme, sheet: boolean): ViewStyle => ({
  minHeight: footerButtonHeight(theme, sheet),
  minWidth: 0,
  flexShrink: 0,
  paddingHorizontal: px(theme, 13),
});

export const footerButtonReach = (theme: UiTheme, sheet: boolean): { top: number; bottom: number } => {
  const reach = reachPast(footerButtonHeight(theme, sheet));
  return { top: reach, bottom: reach };
};
