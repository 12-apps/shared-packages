import { Platform, type TextStyle, type ViewStyle } from 'react-native';

import {
  CODE_EDITOR_BADGE,
  CODE_EDITOR_BODY_PADDING,
  CODE_EDITOR_GUTTER_PADDING,
  CODE_EDITOR_LINE_HEIGHT,
} from './CodeEditor.metrics';
import { badgeGround, badgeInk, captionInk, toolbarGround } from './CodeEditor.inks';
import { alpha } from '../../../tokens/color';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { CODE_EDITOR_CHROME, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import type { UiTheme } from '../../../tokens/theme';

export type EditorChrome = Record<keyof (typeof CODE_EDITOR_CHROME)['light'], string>;

/** The theme's monospace family, else each platform's own, as `Text` does. */
export const monospaceFamily = (theme: UiTheme): string | undefined =>
  theme.typography.monospaceFontFamily ?? Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

/** The web's `Paper elevation={2}` with the field's edge and corner. */
export const frameStyle = (theme: UiTheme): ViewStyle => ({
  backgroundColor: theme.palette.background.paper,
  borderWidth: 1,
  borderColor: resolveFieldEdge(theme.palette.divider, theme.palette.background.paper),
  borderRadius: theme.radius.field,
  boxShadow: ELEVATION_SHADOWS[2],
  overflow: 'hidden',
});

export const toolbarStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: theme.spacing(1),
  paddingVertical: theme.spacing(1),
  paddingHorizontal: theme.spacing(2),
  borderBottomWidth: 1,
  borderBottomColor: alpha(theme.palette.divider, 0.12),
  backgroundColor: toolbarGround(theme),
});

export const badgeStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  paddingVertical: theme.spacing(0.5),
  paddingHorizontal: theme.spacing(1),
  borderRadius: theme.radius.md,
  backgroundColor: badgeGround(theme),
});

export const badgeTextStyle = (theme: UiTheme): TextStyle => ({
  color: badgeInk(theme),
  fontFamily: theme.typography.fontFamily,
  fontSize: CODE_EDITOR_BADGE.fontSize,
  fontWeight: '600',
  textTransform: 'uppercase',
  letterSpacing: CODE_EDITOR_BADGE.fontSize * CODE_EDITOR_BADGE.letterSpacing,
});

/** MUI's `caption` in `text.secondary`. */
export const captionStyle = (theme: UiTheme): TextStyle => ({
  color: captionInk(theme),
  fontFamily: theme.typography.fontFamily,
  fontSize: 12,
  lineHeight: 12 * 1.66,
});

/** The text a line is drawn with, in the gutter and the code alike. */
export const codeTextStyle = (theme: UiTheme, fontSize: number): TextStyle => ({
  fontFamily: monospaceFamily(theme),
  fontSize,
  lineHeight: Math.round(fontSize * CODE_EDITOR_LINE_HEIGHT),
});

export const bodyStyle = (chrome: EditorChrome): ViewStyle => ({ backgroundColor: chrome.background });

export const gutterStyle = (chrome: EditorChrome, width: number): ViewStyle => ({
  width,
  paddingHorizontal: CODE_EDITOR_GUTTER_PADDING,
  borderRightWidth: 1,
  borderRightColor: chrome.gutterBorder,
  backgroundColor: chrome.background,
});

export const lineNumberStyle = (chrome: EditorChrome): TextStyle => ({ color: chrome.lineNumber, textAlign: 'right' });

/** The vertical padding of the scroller's content: Monaco's 16 above and below. */
export const contentPadding: ViewStyle = { paddingVertical: CODE_EDITOR_BODY_PADDING };

/** The code column's inset from the gutter (or from the edge, without line numbers). */
export const codeInset: ViewStyle = { paddingLeft: CODE_EDITOR_GUTTER_PADDING, paddingRight: CODE_EDITOR_GUTTER_PADDING };
