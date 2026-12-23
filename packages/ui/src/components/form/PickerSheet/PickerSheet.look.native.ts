import type { TextStyle, ViewStyle } from 'react-native';

import { FONT_PX, METRICS, PANEL_SHADOW, SHEET_MAX_HEIGHT, TINT_ALPHA, rowIndentPx } from './PickerSheet.metrics';
import { alpha, decomposeColor } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { tintOf } from '../../../tokens/declared-role';
import { PANEL_SHADOW_INK } from '../../../tokens/ink.core';
import { WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { dialogKeyboardLift, dialogLook } from '../../feedback/Dialog/Dialog.look.native';

/** What a native `PickerSheet` paints: the web's numbers in the theme's ink. */

/** One of the design's px at the theme's density, as the web's `rem()` scales it. */
const px = (theme: UiTheme, design: number): number => design * theme.density.factor;

/**
 * A `share` of a colour's OWN strength. The hairline is already a translucent
 * ink, so naming an alpha for it (`alpha(divider, 0.5)`) makes it stronger.
 */
function faded(colour: string, share: number): string {
  return alpha(colour, (decomposeColor(colour).values[3] ?? 1) * share);
}

/** A pressed control, and the row under the keyboard cursor: the hairline at half its strength. */
const quietWash = (theme: UiTheme): string => faded(theme.palette.divider, TINT_ALPHA.hoverWash);

const type = (theme: UiTheme, size: number): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: px(theme, size),
  lineHeight: px(theme, size) * METRICS.lineHeight,
  color: theme.palette.text.primary,
});

const quietType = (theme: UiTheme, size: number): TextStyle => ({
  ...type(theme, size),
  color: theme.palette.text.secondary,
});

export interface SurfaceLook {
  overlay: ViewStyle[];
  paper: ViewStyle[];
}

/** The bottom sheet or the centred dialog, ending where the keyboard starts. */
export function surfaceLook(theme: UiTheme, sheet: boolean, keyboardOverlap: number): SurfaceLook {
  const variant = sheet ? 'sheet' : 'default';
  const base = dialogLook(theme, { variant, size: 'md', borderRadius: 'lg', glass: false, glow: false, pulse: false });
  const lift = dialogKeyboardLift(theme, variant, keyboardOverlap);
  const shadow: ViewStyle = {
    boxShadow: [
      {
        offsetX: 0,
        offsetY: px(theme, PANEL_SHADOW.offsetYPx),
        blurRadius: px(theme, PANEL_SHADOW.blurPx),
        spreadDistance: 0,
        color: alpha(PANEL_SHADOW_INK, PANEL_SHADOW.alpha),
      },
    ],
  };
  if (sheet) {
    const corner = px(theme, METRICS.sheetRadiusPx);
    return {
      overlay: [base.overlay, { paddingTop: 0 }, lift ?? {}],
      paper: [
        base.paper,
        shadow,
        { maxHeight: SHEET_MAX_HEIGHT, borderTopLeftRadius: corner, borderTopRightRadius: corner },
      ],
    };
  }
  const margin = px(theme, METRICS.dialogMarginPx);
  return {
    overlay: [
      base.overlay,
      { padding: 0, paddingHorizontal: margin / 2, paddingTop: margin, paddingBottom: margin },
      lift ?? {},
    ],
    paper: [
      base.paper,
      shadow,
      {
        maxWidth: px(theme, METRICS.dialogWidthPx),
        maxHeight: px(theme, METRICS.dialogMaxHeightPx),
        flexShrink: 1,
        borderRadius: px(theme, METRICS.dialogRadiusPx),
      },
    ],
  };
}

export const headStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  flexShrink: 0,
  gap: px(theme, METRICS.headGapPx),
  paddingVertical: px(theme, METRICS.headPaddingYPx),
  paddingHorizontal: px(theme, METRICS.headPaddingXPx),
  borderBottomWidth: 1,
  borderStyle: 'solid',
  borderBottomColor: faded(theme.palette.divider, TINT_ALPHA.headRule),
});

export const fillStyle: ViewStyle = { flex: 1, minWidth: 0 };

export const kickerStyle = (theme: UiTheme): TextStyle => quietType(theme, FONT_PX.kicker);

export const titleStyle = (theme: UiTheme): TextStyle => ({ ...type(theme, FONT_PX.title), fontWeight: '700' });

/** The close button's side, for its press area to reach past. */
export const closeButtonSize = (theme: UiTheme): number => px(theme, METRICS.closeButtonPx);

export const closeGlyphSize = (theme: UiTheme): number => px(theme, METRICS.closeGlyphPx);

export const closeButtonStyle = (theme: UiTheme, state: { pressed: boolean; focused: boolean }): ViewStyle => ({
  width: closeButtonSize(theme),
  height: closeButtonSize(theme),
  flexShrink: 0,
  alignItems: 'center',
  justifyContent: 'center',
  borderWidth: 1,
  borderStyle: 'solid',
  borderColor: theme.palette.divider,
  borderRadius: px(theme, METRICS.controlRadiusPx),
  backgroundColor: state.pressed ? quietWash(theme) : 'transparent',
  outlineStyle: 'solid',
  outlineWidth: state.focused ? 2 : 0,
  outlineColor: theme.palette.primary.main,
});

/** The body never scrolls: the search and the foot stay put, and the list between them gives way. */
export const bodyStyle = (theme: UiTheme): ViewStyle => ({
  flexShrink: 1,
  gap: px(theme, METRICS.bodyGapPx),
  padding: px(theme, METRICS.bodyPaddingPx),
});

export const searchBoxStyle: ViewStyle = { flexShrink: 0, justifyContent: 'center' };

export const searchGlyphSize = (theme: UiTheme): number => px(theme, METRICS.searchGlyphPx);

/** The magnifier lies over the field, so the whole box takes the tap. */
export const searchGlyphStyle = (theme: UiTheme): ViewStyle => ({
  position: 'absolute',
  left: px(theme, METRICS.searchGlyphInsetPx) + FIELD_BORDER_WIDTH,
  zIndex: 1,
  pointerEvents: 'none',
});

export function searchFieldStyle(theme: UiTheme, focused: boolean): TextStyle {
  const { background, divider, primary, text } = theme.palette;
  return {
    fontFamily: theme.typography.fontFamily,
    fontSize: px(theme, FONT_PX.search),
    color: text.primary,
    width: '100%',
    minHeight: fieldHeightPx(theme.fieldHeight),
    paddingVertical: 0,
    paddingLeft: px(theme, METRICS.searchGlyphInsetPx + METRICS.searchGlyphPx + METRICS.searchGlyphGapPx),
    paddingRight: px(theme, METRICS.searchPaddingRightPx),
    borderWidth: FIELD_BORDER_WIDTH,
    borderStyle: 'solid',
    borderColor: focused ? primary.main : resolveFieldEdge(divider, background.paper, theme.contrast.nonText),
    borderRadius: theme.radius.field,
    // White on the light sheet, the sheet's own paper on a dark one.
    backgroundColor: theme.mode === 'dark' ? background.paper : WHITE,
    boxShadow: focused
      ? [
          {
            offsetX: 0,
            offsetY: 0,
            blurRadius: 0,
            spreadDistance: px(theme, METRICS.focusRingPx),
            color: alpha(primary.main, TINT_ALPHA.focusRing),
          },
        ]
      : undefined,
    // A browser's own focus ring is `outline-style: auto`, which ignores a
    // width of 0: naming a style is what turns it off.
    outlineStyle: 'solid',
    outlineWidth: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  };
}

const rowMinHeight = (theme: UiTheme): number => px(theme, METRICS.rowMinHeightPx);

/** Capped as on the web, and never shorter than one row however little room is left. */
export const listStyle = (theme: UiTheme): ViewStyle => ({
  flexGrow: 0,
  flexShrink: 1,
  minHeight: rowMinHeight(theme),
  maxHeight: px(theme, METRICS.listMaxHeightPx),
});

export const listContentStyle = (theme: UiTheme): ViewStyle => ({ gap: px(theme, METRICS.listGapPx) });

export interface RowState {
  selected: boolean;
  /** Under the keyboard cursor. */
  active: boolean;
  pressed: boolean;
  /** Tree depth, 0 while searching. */
  depth: number;
}

function rowGround(theme: UiTheme, { selected, active, pressed }: RowState): string {
  if (selected) return alpha(tintOf(theme.palette.primary), TINT_ALPHA.selectedRow);
  return active || pressed ? quietWash(theme) : 'transparent';
}

export const rowStyle = (theme: UiTheme, state: RowState): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  minHeight: rowMinHeight(theme),
  gap: px(theme, METRICS.rowGapPx),
  padding: px(theme, METRICS.rowPaddingPx),
  paddingLeft: px(theme, rowIndentPx(state.depth)),
  borderRadius: px(theme, METRICS.controlRadiusPx),
  backgroundColor: rowGround(theme, state),
  boxShadow: state.active
    ? [
        {
          offsetX: 0,
          offsetY: 0,
          blurRadius: 0,
          spreadDistance: 1,
          color: alpha(theme.palette.primary.main, TINT_ALPHA.cursorRing),
          inset: true,
        },
      ]
    : undefined,
});

export const rowLabelStyle = (theme: UiTheme): TextStyle => type(theme, FONT_PX.label);

export const rowMetaStyle = (theme: UiTheme): TextStyle => quietType(theme, FONT_PX.small);

export const createLabelStyle = (theme: UiTheme): TextStyle => ({
  ...rowLabelStyle(theme),
  color: theme.palette.primary.main,
  fontWeight: '600',
});

export const checkGlyphSize = (theme: UiTheme): number => px(theme, METRICS.checkGlyphPx);

export const emptyStyle = (theme: UiTheme): ViewStyle => ({ padding: px(theme, METRICS.emptyPaddingPx) });

export const footStyle = (theme: UiTheme): TextStyle => ({ ...quietType(theme, FONT_PX.small), flexShrink: 0 });
