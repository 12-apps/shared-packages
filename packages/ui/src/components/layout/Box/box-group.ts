import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type { BoxBaseProps, BoxDirection } from './Box.base';
import { belowList } from './box-below';
import type { BoxBelow } from './box-below-entry';

/** HOW A BOX TREATS ITS CHILDREN AS A GROUP (web): the rule between them, the room they share, and a box with none. */

/** What a `hideWhenEmpty` box carries, so that a divided parent knows an empty one is not drawn (an empty `<img>` is). */
const HIDES_EMPTY = 'data-hides-empty';
export const emptyMark = (hides: boolean | undefined): false | undefined | Record<string, ''> => hides && { [HIDES_EMPTY]: '' };

/** A child that is drawn. The markup of a server has a `<style>` before each child, which is none; nor is a `hidden` one. */
const DRAWN = `:not(style):not([hidden]):not([${HIDES_EMPTY}]:empty)`;
/** Every child drawn after another drawn one. A component that renders nothing is not in the page at all. */
const FOLLOWERS = `& > ${DRAWN} ~ ${DRAWN}`;

/** The edge of a child that faces the one before it. */
const FACING = { column: 'borderTop', 'column-reverse': 'borderBottom', row: 'borderInlineStart', 'row-reverse': 'borderInlineEnd' } as const;

/** Named twice, so the parent's answer wins over a child's own class whichever was written to the page first. */
const SHARED = '&& > *';
/**
 * Lets a child of a column be shorter than its content. It weighs nothing, so
 * a least height of the child's own stays, whichever way the box is turned. The
 * `*` is needed: a key that starts with `:` gets the box's class put before it.
 */
const SHRINKS = '*:where(&) > *';
const SHARES = {
  equal: { [SHARED]: { flex: '1 1 0%', minWidth: 0 }, [SHRINKS]: { minHeight: 0 } },
  natural: { [SHARED]: { flex: '1 1 auto' } },
};

/** `divided`: the theme's divider on the facing edge, moved to the new one under each `below` that turns the box. */
function dividedSx({ direction = 'column', below }: BoxBaseProps, theme: Theme, queryOf: (entry: BoxBelow) => string): SxProps<Theme>[] {
  const rule = `1px solid ${theme.palette.divider}`;
  const written: Record<string, 0> = {};
  const ruled = (facing: BoxDirection) => {
    const edges = { ...written, [FACING[facing]]: rule };
    written[FACING[facing]] = 0;
    return { [FOLLOWERS]: edges };
  };
  return [ruled(direction), ...belowList(below).map((entry) => entry.direction && { [queryOf(entry)]: ruled(entry.direction) })] as SxProps<Theme>[];
}

export function groupSx(props: BoxBaseProps, theme: Theme, queryOf: (entry: BoxBelow) => string): SxProps<Theme>[] {
  return [
    props.share && SHARES[props.share],
    ...(props.divided ? dividedSx(props, theme, queryOf) : []),
    props.hideWhenEmpty && { '&:empty': { display: 'none' } },
  ] as SxProps<Theme>[];
}
