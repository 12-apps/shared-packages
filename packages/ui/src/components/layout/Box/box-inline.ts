import type { BoxBaseProps } from './Box.base';
import { isBoxFlex, isBoxGrid } from './box-layout';
import type { InlineAnswer } from '../../../platform/inline-level';

/**
 * Whether the web lays an element with `Box`'s props out inline. A flex prop or
 * a grid makes a block of it even over an inline `display`; short of those its
 * `display` says, and with none it is what the element is by itself. `below` is
 * not read: it depends on a width no static knows. A `flow` says it outright,
 * and with none drawn the box is laid out as what it holds.
 */
export function sharesLine(props: Readonly<Record<string, unknown>>, byItself: InlineAnswer): InlineAnswer {
  const box = props as BoxBaseProps;
  if (box.flow === 'none') return { holds: box.children };
  if (box.flow !== undefined) return box.flow === 'inline';
  if (isBoxFlex(box) || isBoxGrid(box)) return false;
  return props.display === undefined ? byItself : /^(inline|none)/.test(String(props.display));
}
