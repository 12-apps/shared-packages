import type { ButtonBelow } from './Button.base';
import { useBelowHolds } from '../../layout/Box/box-container.native';
import { textStepOf } from '../../typography/Text/Text.metrics';

/**
 * `below` (FUT-9156) on native: while the container it names (or the nearest)
 * measures under its width, the button's props with `dense` written over them
 * and the label's size in dp. `iconSize` is read by nothing here: the button
 * does not draw the icon node, which sizes itself (see NATIVE-NOTES).
 */
export function useButtonBelow<P extends { below?: ButtonBelow; dense?: boolean }>(props: P): { props: P; labelFontSize: number | undefined } {
  const below = useBelowHolds(props.below) ? props.below : undefined;
  if (below === undefined) return { props, labelFontSize: undefined };
  return {
    props: below.dense ? { ...props, dense: true } : props,
    labelFontSize: below.labelSize === undefined ? undefined : textStepOf(below.labelSize).fontSize,
  };
}
