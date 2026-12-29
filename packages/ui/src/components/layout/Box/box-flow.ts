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

/** The `display` a `below` entry with `columns` or `rows` gives the box: none where it is a grid already, or is not drawn at all. */
export const gridBelow = (props: BoxBaseProps): string | null =>
  isBoxGrid(props) || props.flow === 'none' ? null : props.flow === 'inline' ? 'inline-grid' : 'grid';

const RESET = { margin: 0, padding: 0, border: 0 } as const;

/**
 * `plain`: a list or a fieldset without the look the browser gives it. Passed
 * as MUI's own props ahead of the caller's, so any margin, padding or border
 * the caller writes, short name or long, is written after it.
 */
export const plainReset = (plain: boolean | undefined): false | undefined | typeof RESET => plain && RESET;

/** Safari stops announcing a list drawn with no bullets, so a plain one says that it is a list. */
export const plainRole = (plain: boolean | undefined, component: unknown): 'list' | undefined =>
  plain && (component === 'ul' || component === 'ol') ? 'list' : undefined;
