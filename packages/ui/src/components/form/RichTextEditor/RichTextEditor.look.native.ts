import type { ViewStyle } from 'react-native';

import type { RichTextPageTheme } from './RichTextEditor.bridge.native';
import {
  ACTIVE_FORMAT_ALPHA,
  CODE_BACKGROUND_ALPHA,
  QUOTE_BACKGROUND_ALPHA,
  RICH_TEXT_FOCUS_RING,
} from './RichTextEditor.metrics';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import type { UiTheme } from '../../../tokens/theme';

/** The colours and type the editing page draws with, every one read from the theme. */
export function pageThemeOf(theme: UiTheme): RichTextPageTheme {
  const { palette } = theme;
  const body = theme.typography.sizes.md;
  return {
    text: palette.text.primary,
    placeholder: palette.text.secondary,
    disabledText: palette.text.disabled,
    accent: palette.primary.main,
    quoteEdge: palette.primary.main,
    quoteBackground: alpha(palette.primary.main, QUOTE_BACKGROUND_ALPHA),
    codeBackground: alpha(palette.text.primary, CODE_BACKGROUND_ALPHA),
    // The page names a family only when the theme does; otherwise its own system one.
    fontFamily: theme.typography.fontFamily ?? 'system-ui, sans-serif',
    fontSizePx: body.fontSize,
    lineHeight: body.lineHeight,
    spacingPx: theme.spacing(1),
  };
}

export interface FrameState {
  focused: boolean;
  disabled: boolean;
}

/** The web's `Paper` shell: the field edge and radius, the focus ring, the disabled ground. */
export function frameStyle(theme: UiTheme, state: FrameState): ViewStyle {
  const { palette } = theme;
  const focused = state.focused && !state.disabled;
  return {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 1,
    borderStyle: 'solid',
    borderRadius: theme.radius.field,
    borderColor: focused ? palette.primary.main : resolveFieldEdge(palette.divider, palette.background.paper),
    backgroundColor: state.disabled ? palette.action.disabledBackground : palette.background.paper,
    ...(focused
      ? { boxShadow: `0 0 0 ${RICH_TEXT_FOCUS_RING.width}px ${alpha(palette.primary.main, RICH_TEXT_FOCUS_RING.alpha)}` }
      : {}),
  };
}

/** A toolbar button's round: the selected wash while its format is on, the hover wash while held. */
export function actionRoundColor(theme: UiTheme, active: boolean, down: boolean): string | undefined {
  if (active) return alpha(theme.palette.primary.main, ACTIVE_FORMAT_ALPHA);
  return down ? theme.palette.action.hover : undefined;
}

/** A toolbar glyph's ink. */
export function actionInk(theme: UiTheme, active: boolean, disabled: boolean): string {
  if (disabled) return theme.palette.action.disabled;
  return active ? theme.palette.primary.main : theme.palette.action.active;
}
