import type { TextStyle, ViewStyle } from 'react-native';

import type { CategoryCheckState } from './category-tree';
import {
  ACCENT_ALPHA,
  CHECK_MARK,
  CHEVRON,
  CHIP,
  EMPTY,
  FOOTER,
  LIST,
  METRICS,
  PANEL_HEAD,
  PANEL_SHADOW,
  PINNED,
  ROW,
  SECTION_HEAD,
  SHEET,
  SKELETON,
  TRIGGER,
  TRIGGER_CHEVRON,
  TRIGGER_CLEAR,
  TRIGGER_COUNT,
} from './CategorySelect.metrics';
import { monoFamily } from '../../../platform/mono-family.native';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { HIGHLIGHT_MARK, PANEL_SHADOW_INK } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { dialogLook } from '../../feedback/Dialog/Dialog.look.native';

/** What a native `CategorySelect` paints: the web's numbers in the theme's ink. */

/** The side of what a finger presses, however small its picture is. */
const TOUCH = 44;

/** How far past a side of `size` a press reaches, so that a finger has {@link TOUCH}. */
const reachPast = (size: number): number => Math.max(0, Math.ceil((TOUCH - size) / 2));

/** One of the design's px at the theme's density, as the web's `rem()` scales it. */
export const px = (theme: UiTheme, design: number): number => design * theme.density.factor;

const accent = (theme: UiTheme, share: number): string => alpha(theme.palette.primary.main, share);

const type = (theme: UiTheme, size: number, color: string): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: px(theme, size),
  color,
});

/**
 * A line the web sets at `line-height: 1`. A device cuts the accents off a line
 * that tight, so the line has their room and takes the same out of its margins.
 */
const tightLine = (size: number): TextStyle => ({ lineHeight: size * 1.4, marginVertical: size * -0.2 });

const ring = (theme: UiTheme, share: number): ViewStyle => ({
  boxShadow: [
    { offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: px(theme, TRIGGER.ringWidth), color: accent(theme, share) },
  ],
});

/** The keyboard's ring round a small control. */
const focusOutline = (theme: UiTheme, focused: boolean): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: focused ? px(theme, ROW.focusOutlineWidth) : 0,
  outlineColor: theme.palette.primary.main,
});

export interface PressState {
  pressed: boolean;
  /** The keyboard's focus, as a browser rings it. */
  focused: boolean;
}

// The trigger ---------------------------------------------------------------

export interface TriggerState extends PressState {
  selected: boolean;
  open: boolean;
  disabled: boolean;
  fullWidth: boolean;
  size: SizeValue | undefined;
}

/** The box round the trigger and its clear button, which are siblings. */
export const triggerBoxStyle = ({ fullWidth, disabled }: TriggerState): ViewStyle => ({
  alignSelf: fullWidth ? 'stretch' : 'flex-start',
  maxWidth: '100%',
  opacity: disabled ? TRIGGER.disabledOpacity : 1,
});

export const triggerInk = (theme: UiTheme, selected: boolean): string =>
  selected ? theme.palette.primary.dark : theme.palette.text.primary;

function triggerEdge(theme: UiTheme, { selected, open, focused, pressed }: TriggerState): string {
  const { primary, text, divider, background } = theme.palette;
  if (focused) return primary.main;
  if (open || selected) return accent(theme, ACCENT_ALPHA.edge);
  return pressed ? text.disabled : resolveFieldEdge(divider, background.paper);
}

function triggerRing(theme: UiTheme, { open, focused }: TriggerState): ViewStyle {
  if (focused) return ring(theme, ACCENT_ALPHA.focusRing);
  return open ? ring(theme, ACCENT_ALPHA.ring) : {};
}

export const triggerStyle = (theme: UiTheme, state: TriggerState): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: px(theme, TRIGGER.gap),
  minHeight: fieldHeightPx(theme.fieldHeight, state.size),
  paddingLeft: px(theme, TRIGGER.paddingStart),
  paddingRight: px(theme, TRIGGER.paddingEnd),
  borderWidth: FIELD_BORDER_WIDTH,
  borderStyle: 'solid',
  borderColor: triggerEdge(theme, state),
  borderRadius: theme.radius.field,
  backgroundColor: state.selected ? accent(theme, ACCENT_ALPHA.soft) : theme.palette.background.paper,
  outlineStyle: 'solid',
  outlineWidth: 0,
  ...triggerRing(theme, state),
});

/** The compact trigger's label stops here; a full-width one takes what is left. */
const LABEL_MAX_WIDTH = 190;

export const triggerLabelStyle = (theme: UiTheme, selected: boolean, fullWidth: boolean): TextStyle => ({
  ...type(theme, TRIGGER.fontSize, triggerInk(theme, selected)),
  minWidth: 0,
  flexShrink: 1,
  ...(fullWidth ? { flexGrow: 1 } : { maxWidth: px(theme, LABEL_MAX_WIDTH) }),
});

export const countPillStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 0,
  alignItems: 'center',
  minWidth: px(theme, TRIGGER_COUNT.minWidth),
  paddingVertical: px(theme, TRIGGER_COUNT.paddingY),
  paddingHorizontal: px(theme, TRIGGER_COUNT.paddingX),
  borderRadius: px(theme, TRIGGER_COUNT.radius),
  backgroundColor: theme.palette.primary.main,
});

export const countTextStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, TRIGGER_COUNT.fontSize, theme.palette.primary.contrastText),
  ...tightLine(px(theme, TRIGGER_COUNT.fontSize)),
  fontWeight: '600',
});

/** The caret's box is the design's; its glyph fills less of a box than the web's, so it is drawn larger. */
export const caretSize = (theme: UiTheme): number => px(theme, TRIGGER_CHEVRON.size);
export const caretGlyphSize = (theme: UiTheme): number => caretSize(theme) * 1.45;

export const caretStyle = (theme: UiTheme, open: boolean): ViewStyle => ({
  width: caretSize(theme),
  height: caretSize(theme),
  flexShrink: 0,
  alignItems: 'center',
  justifyContent: 'center',
  opacity: TRIGGER_CHEVRON.opacity,
  transform: [{ rotate: open ? `${TRIGGER_CHEVRON.openRotateDeg}deg` : '0deg' }],
});

export const triggerClearSize = (theme: UiTheme): number => px(theme, TRIGGER_CLEAR.size);

/**
 * The clear button lies over the room the trigger keeps for it. It reaches the
 * caret and no further, or a press on the caret would empty the selection; the
 * rest of its width is on the label's side.
 */
export const triggerClearStyle = (theme: UiTheme, size: SizeValue | undefined): ViewStyle => ({
  position: 'absolute',
  top: -reachPast(fieldHeightPx(theme.fieldHeight, size)),
  bottom: -reachPast(fieldHeightPx(theme.fieldHeight, size)),
  right: FIELD_BORDER_WIDTH + px(theme, TRIGGER.paddingEnd) + caretSize(theme),
  width: Math.max(TOUCH, triggerClearSize(theme) + px(theme, TRIGGER.gap)),
  paddingRight: px(theme, TRIGGER.gap),
  alignItems: 'flex-end',
  justifyContent: 'center',
  outlineStyle: 'solid',
  outlineWidth: 0,
});

export const triggerClearPictureStyle = (theme: UiTheme, state: PressState): ViewStyle => ({
  width: triggerClearSize(theme),
  height: triggerClearSize(theme),
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: px(theme, TRIGGER_CLEAR.radius),
  backgroundColor: state.pressed ? theme.palette.action.hover : 'transparent',
  opacity: state.pressed || state.focused ? 1 : TRIGGER_CLEAR.opacity,
  ...focusOutline(theme, state.focused),
});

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

export const headStyle = (theme: UiTheme, sheet: boolean): ViewStyle => ({
  flexShrink: 0,
  paddingTop: px(theme, sheet ? PANEL_HEAD.sheetPaddingTop : PANEL_HEAD.paddingTop),
  paddingHorizontal: px(theme, PANEL_HEAD.paddingX),
  paddingBottom: px(theme, PANEL_HEAD.paddingBottom),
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
    borderColor: focused ? primary.main : resolveFieldEdge(divider, background.paper),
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
  marginTop: px(theme, 8),
});

export const quickTextStyle = (theme: UiTheme, state: PressState & { disabled: boolean }): TextStyle => ({
  ...type(theme, 12, state.disabled ? theme.palette.text.disabled : theme.palette.primary.main),
  fontWeight: '600',
  textDecorationLine: state.pressed || state.focused ? 'underline' : 'none',
});

/** A line of 12px text takes a finger's height through its hit slop. */
export const QUICK_REACH = { top: 12, bottom: 12, left: 4, right: 4 };

export const quickDotStyle = (theme: UiTheme): TextStyle => type(theme, 12, theme.palette.divider);

// The pinned tray -----------------------------------------------------------

export const trayStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 0,
  paddingVertical: px(theme, PINNED.paddingY),
  paddingHorizontal: px(theme, PINNED.paddingX),
  borderBottomWidth: 1,
  borderStyle: 'solid',
  borderBottomColor: theme.palette.divider,
  backgroundColor: accent(theme, ACCENT_ALPHA.pinnedTray),
});

const capsStyle = (theme: UiTheme, size: number, spacingEm: number): TextStyle => ({
  ...type(theme, size, theme.palette.text.secondary),
  ...tightLine(px(theme, size)),
  fontWeight: '600',
  letterSpacing: px(theme, size) * spacingEm,
  textTransform: 'uppercase',
});

export const trayLabelStyle = (theme: UiTheme): TextStyle =>
  capsStyle(theme, PINNED.labelFontSize, PINNED.labelLetterSpacingEm);

export const trayScrollStyle = (theme: UiTheme): ViewStyle => ({
  flexGrow: 0,
  marginTop: px(theme, PINNED.labelMarginBottom),
  maxHeight: px(theme, PINNED.chipsMaxHeight),
});

export const chipWrapStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  gap: px(theme, PINNED.chipGap),
});

export const chipInk = (theme: UiTheme): string => theme.palette.primary.dark;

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
  backgroundColor: accent(theme, ACCENT_ALPHA.soft),
});

export const chipTextStyle = (theme: UiTheme): TextStyle => ({ ...type(theme, CHIP.fontSize, chipInk(theme)), flexShrink: 1 });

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
  backgroundColor: state.pressed ? accent(theme, ACCENT_ALPHA.chipRemoveHover) : 'transparent',
  opacity: state.pressed || state.focused ? 1 : CHIP.removeOpacity,
  ...focusOutline(theme, state.focused),
});

// The list ------------------------------------------------------------------

const rowHeight = (theme: UiTheme, sheet: boolean): number =>
  px(theme, sheet ? METRICS.sheetRowHeightPx : METRICS.rowHeightPx);

/** Capped as on the web, and never shorter than one row however little room is left. */
export const listStyle = (theme: UiTheme, sheet: boolean): ViewStyle => ({
  flexGrow: 0,
  flexShrink: 1,
  minHeight: rowHeight(theme, sheet),
  maxHeight: px(theme, sheet ? METRICS.sheetListMaxHeightPx : METRICS.listMaxHeightPx),
});

export const listContentStyle = (theme: UiTheme): ViewStyle => ({
  paddingTop: px(theme, LIST.paddingTop),
  paddingBottom: px(theme, LIST.paddingBottom),
});

/** The list's side padding is each cell's, so the chevron may reach into it. */
export const cellStyle = (theme: UiTheme): ViewStyle => ({ paddingHorizontal: px(theme, LIST.paddingX) });

const rowInset = (depth: number): number => (depth === 0 ? ROW.paddingX : depth * METRICS.rowIndentStepPx);

export const rowStyle = (theme: UiTheme, depth: number, sheet: boolean, state: PressState): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: px(theme, ROW.gap),
  minHeight: rowHeight(theme, sheet),
  paddingLeft: px(theme, rowInset(depth)),
  paddingRight: px(theme, ROW.paddingX),
  borderRadius: px(theme, METRICS.rowRadiusPx),
  backgroundColor: state.pressed ? theme.palette.action.hover : 'transparent',
  ...focusOutline(theme, state.focused),
});

export const chevronSize = (theme: UiTheme): number => px(theme, METRICS.chevronButtonPx);

/** The chevron's press ends where the row's own control starts, and grows the other way. */
export function chevronStyle(theme: UiTheme, depth: number): ViewStyle {
  const end = px(theme, LIST.paddingX + rowInset(depth) + METRICS.chevronButtonPx + ROW.gap);
  return {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: end - TOUCH,
    width: TOUCH,
    paddingRight: px(theme, ROW.gap),
    alignItems: 'flex-end',
    justifyContent: 'center',
    outlineStyle: 'solid',
    outlineWidth: 0,
  };
}

/** The little a row's height is short of a finger's, above and below it. */
export const chevronReach = (theme: UiTheme, sheet: boolean): { top: number; bottom: number } => {
  const reach = reachPast(rowHeight(theme, sheet));
  return { top: reach, bottom: reach };
};

export const chevronPictureStyle = (theme: UiTheme, state: PressState): ViewStyle => ({
  width: chevronSize(theme),
  height: chevronSize(theme),
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: px(theme, CHEVRON.radius),
  backgroundColor: state.pressed ? theme.palette.action.hover : 'transparent',
  ...focusOutline(theme, state.focused),
});

export const controlSize = (theme: UiTheme): number => px(theme, METRICS.boxSizePx);

const controlBase = (theme: UiTheme): ViewStyle => ({
  width: controlSize(theme),
  height: controlSize(theme),
  flexShrink: 0,
  borderStyle: 'solid',
});

export const checkboxStyle = (theme: UiTheme, state: CategoryCheckState): ViewStyle => {
  const { background, divider, primary } = theme.palette;
  return {
    ...controlBase(theme),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: px(theme, CHECK_MARK.borderWidth),
    borderColor: state === 'off' ? divider : primary.main,
    borderRadius: px(theme, CHECK_MARK.radius),
    backgroundColor: state === 'off' ? background.paper : primary.main,
  };
};

export const checkboxBarStyle = (theme: UiTheme): ViewStyle => ({
  width: px(theme, CHECK_MARK.barWidth),
  height: px(theme, CHECK_MARK.barHeight),
  borderRadius: px(theme, CHECK_MARK.barRadius),
  backgroundColor: theme.palette.primary.contrastText,
});

export const radioStyle = (theme: UiTheme, on: boolean): ViewStyle => ({
  ...controlBase(theme),
  borderWidth: px(theme, on ? CHECK_MARK.radioOnBorderWidth : CHECK_MARK.borderWidth),
  borderColor: on ? theme.palette.primary.main : theme.palette.divider,
  borderRadius: controlSize(theme) / 2,
  backgroundColor: theme.palette.background.paper,
});

export const nameStyle = (theme: UiTheme, top: boolean): TextStyle => ({
  ...type(theme, ROW.nameFontSize, top ? theme.palette.text.primary : theme.palette.text.secondary),
  flex: 1,
  minWidth: 0,
  fontWeight: top ? '600' : '400',
});

export const metaStyle = (theme: UiTheme, selected: boolean): TextStyle => ({
  ...type(theme, ROW.metaFontSize, selected ? theme.palette.primary.main : theme.palette.text.secondary),
  fontFamily: monoFamily(theme),
  flexShrink: 0,
  fontWeight: selected ? '600' : '500',
});

export const markStyle: TextStyle = { backgroundColor: HIGHLIGHT_MARK };

export const sectionHeadStyle = (theme: UiTheme): ViewStyle => ({
  paddingTop: px(theme, SECTION_HEAD.paddingTop),
  paddingHorizontal: px(theme, SECTION_HEAD.paddingX),
  paddingBottom: px(theme, SECTION_HEAD.paddingBottom),
});

export const sectionHeadTextStyle = (theme: UiTheme): TextStyle =>
  capsStyle(theme, SECTION_HEAD.fontSize, SECTION_HEAD.letterSpacingEm);

/** The web's margins collapse into one between two of them, which a `gap` is. */
export const skeletonsStyle = (theme: UiTheme): ViewStyle => ({
  gap: px(theme, SKELETON.marginY),
  paddingVertical: px(theme, SKELETON.marginY),
  paddingHorizontal: px(theme, LIST.paddingX + SKELETON.marginX),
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
  marginBottom: px(theme, EMPTY.titleMarginBottom),
});

export const emptyBodyStyle = (theme: UiTheme): TextStyle => ({
  ...type(theme, EMPTY.bodyFontSize, theme.palette.text.secondary),
  lineHeight: px(theme, EMPTY.bodyFontSize) * EMPTY.bodyLineHeight,
  textAlign: 'center',
  marginBottom: px(theme, EMPTY.bodyMarginBottom),
});

export const buttonRowStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: px(theme, 6),
});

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
