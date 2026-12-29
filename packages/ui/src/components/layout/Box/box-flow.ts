import type { BoxBaseProps } from './Box.base';
import { isBoxFlex, isBoxGrid } from './box-layout';

/**
 * `flow` as CSS `display`: the box in the line of text, on a line of its own,
 * or no box at all. A box with a flex prop or a grid stays one inside.
 */
function flowDisplay(props: BoxBaseProps): string {
  if (props.flow === 'none') return 'contents';
  const inside = isBoxGrid(props) ? 'grid' : isBoxFlex(props) ? 'flex' : '';
  if (props.flow === 'block') return inside || 'block';
  return inside ? `inline-${inside}` : 'inline';
}

/** What `flow` writes: the `display` alone, and nothing for a box that names none. */
export const flowSx = (props: BoxBaseProps): false | { display: string } => (props.flow ? { display: flowDisplay(props) } : false);

const PLAIN = { listStyle: 'none', margin: 0, padding: 0, border: 0 } as const;

/** `plain`: a list or a fieldset without the look the browser gives it. The box's own margin, padding and border are written after it. */
export const plainSx = (plain: boolean | undefined): false | typeof PLAIN => (plain ? PLAIN : false);

/** Safari stops announcing a list drawn with no bullets, so a plain one says that it is a list. */
export const plainRole = (plain: boolean | undefined, component: unknown): 'list' | undefined =>
  plain && (component === 'ul' || component === 'ol') ? 'list' : undefined;
