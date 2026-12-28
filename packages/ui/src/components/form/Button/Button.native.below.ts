import type { ButtonBaseProps, ButtonBelow } from './Button.base';
import { useBelowHolds } from '../../layout/Box/box-container.native';
import { textStepOf } from '../../typography/Text/Text.metrics';

type BelowProps = Pick<ButtonBaseProps, 'below' | 'dense' | 'labelSize' | 'paddingX' | 'inline' | 'children'>;

/**
 * `below` (FUT-9156) on native: while the container it names (or the nearest)
 * measures under its width, the button's props with `dense` written over them
 * and the label's size in dp, over the button's own `labelSize`, which an
 * `inline` button does not read; `below`'s `dense` also wins over `paddingX`,
 * as the web's query does, where there is a label to be dense around.
 * `iconSize` is read by nothing here: the button does not draw the icon node,
 * which sizes itself (see NATIVE-NOTES).
 */
export function useButtonBelow<P extends BelowProps>(props: P): { props: P; labelFontSize: number | undefined } {
  const below: Partial<ButtonBelow> = (useBelowHolds(props.below) && props.below) || {};
  const labelSize = below.labelSize ?? (props.inline ? undefined : props.labelSize);
  const paddingX = props.children == null ? props.paddingX : undefined;
  return {
    props: below.dense ? { ...props, dense: true, paddingX } : props,
    labelFontSize: labelSize === undefined ? undefined : textStepOf(labelSize).fontSize,
  };
}
