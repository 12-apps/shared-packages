import type { TextStyle, ViewStyle } from 'react-native';

import type { ToggleGroupBaseProps } from './ToggleGroup.base';
import { FRAMED_FRAME, FRAMED_STACK_GAP } from './ToggleGroup.metrics';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';

/**
 * What the native `framed` look draws differently when asked (FUT-9158): the
 * inverse choice, the icon above the label and the parts that never shrink
 * under their label. `frame="raised"` draws as the paper frame does: native
 * has no host surface key, and Box's `raised` is the paper there too.
 */
interface FramedPaint {
  part: (chosen: boolean, disabled: boolean, first: boolean, previousChosen: boolean) => ViewStyle;
  label: (chosen: boolean, disabled: boolean) => TextStyle;
}

/**
 * The inverse choice over a framed paint: the body ink as the chosen part's
 * ground and the page ground as its ink. A disabled part keeps the greyed pair.
 */
export function withInverseChoice<P extends FramedPaint>(
  paint: P,
  theme: UiTheme,
  selection: ToggleGroupBaseProps['selection'],
): P {
  if (selection !== 'inverse') return paint;
  const inverts = (chosen: boolean, disabled: boolean): boolean => chosen && !disabled;
  return {
    ...paint,
    part: (chosen, disabled, first, previousChosen) => ({
      ...paint.part(chosen, disabled, first, previousChosen),
      ...(inverts(chosen, disabled) ? { backgroundColor: theme.palette.text.primary } : {}),
    }),
    label: (chosen, disabled) => ({
      ...paint.label(chosen, disabled),
      ...(inverts(chosen, disabled) ? { color: theme.palette.background.default } : {}),
    }),
  };
}

/** The label row with its icon above the label, and that label held to its part's width so one line still cuts it. */
export const FRAMED_STACK: { row: ViewStyle; label: TextStyle } = {
  row: { flexDirection: 'column', gap: FRAMED_STACK_GAP },
  label: { maxWidth: '100%' },
};

/** Whether the props ask a framed control for parts that never shrink under their label. */
export const holdsContent = (props: Pick<ToggleGroupBaseProps, 'look' | 'partMinWidth'>): boolean =>
  props.look === 'framed' && props.partMinWidth === 'content';

/**
 * `partMinWidth="content"`: once the ruler has reported, each part is at least
 * the widest label plus its two side paddings, and the frame, which takes no
 * minimum from its content on native, is at least its parts, their margins,
 * its padding and its border wide, with no `maxWidth` to hold it in. Before a
 * report (`widest` 0), and without the prop, the frame and the parts are as given.
 */
export function contentWidths(
  theme: UiTheme,
  frame: ViewStyle,
  measure: { holds: boolean; widest: number; sidePadding: number | undefined; count: number },
): { frame: ViewStyle; part: ViewStyle | null } {
  if (!measure.holds || measure.widest <= 0) return { frame, part: null };
  const part = measure.widest + 2 * (measure.sidePadding ?? 0);
  const { maxWidth: _maxWidth, ...open } = frame;
  const edges = 2 * (FRAMED_FRAME.padding + FIELD_BORDER_WIDTH);
  return {
    frame: { ...open, minWidth: measure.count * (part + 2 * theme.spacing(0.5)) + edges },
    part: { minWidth: part },
  };
}
