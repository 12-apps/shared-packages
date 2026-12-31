import type { TextStyle, ViewStyle } from 'react-native';

import { TOUCH, type PressState, focusOutline, px, reachPast, ring, tightLine, type } from './CategorySelect.look.native';
import { accentWash, triggerAccentEdge, triggerAccentInk, triggerClearWash, triggerEdgeHeld } from './accent-ink';
import { ACCENT_ALPHA, TRIGGER, TRIGGER_CHEVRON, TRIGGER_CLEAR, TRIGGER_COUNT } from './CategorySelect.metrics';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { FIELD_BORDER_WIDTH, fieldHeightPx } from '../../../tokens/field-height.core';
import { roleLine } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

/** What the native trigger and its clear button paint. */

export interface TriggerState extends PressState {
  selected: boolean;
  open: boolean;
  disabled: boolean;
  error: boolean;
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
  selected ? triggerAccentInk(theme) : theme.palette.text.primary;

function triggerEdge(theme: UiTheme, { error, selected, open, focused, pressed }: TriggerState): string {
  const { text, divider, background, danger } = theme.palette;
  // The colour says the error, as on `Input`; the focus still has its ring.
  if (error) return triggerEdgeHeld(theme, selected, roleLine(theme, danger), danger.main);
  if (focused || open || selected) return triggerAccentEdge(theme, selected);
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
  backgroundColor: state.selected ? accentWash(theme) : theme.palette.background.paper,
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
const caretSize = (theme: UiTheme): number => px(theme, TRIGGER_CHEVRON.size);
export const caretGlyphSize = (theme: UiTheme): number => caretSize(theme) * 1.25;

export const caretStyle = (theme: UiTheme, { open, disabled }: Pick<TriggerState, 'open' | 'disabled'>): ViewStyle => ({
  width: caretSize(theme),
  height: caretSize(theme),
  flexShrink: 0,
  alignItems: 'center',
  justifyContent: 'center',
  opacity: disabled ? TRIGGER_CHEVRON.disabledOpacity : 1,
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
  backgroundColor: state.pressed ? triggerClearWash(theme) : 'transparent',
  ...focusOutline(theme, state.focused),
});
