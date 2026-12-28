import type { Theme } from '@mui/material/styles/index.js';

import { containerIdent, type ContainerRange } from './box-below';
import { lengthCss } from './box-px-css';

/** The container an entry asks: the one it names, or with no name the nearest. */
const asked = ({ container }: ContainerRange): string => `@container ${container === undefined ? '' : `${containerIdent(container)} `}`;

/** Where an entry holds, `from` in and `width` out, so "under 900" is exactly that (no `899.98`). */
function rangeOf(theme: Theme, { from, width }: ContainerRange): string {
  const lines = [
    ...(from === undefined ? [] : [`(width >= ${lengthCss(theme, from)})`]),
    ...(width === undefined ? [] : [`(width < ${lengthCss(theme, width)})`]),
  ];
  return lines.join(' and ');
}

/**
 * The container query a `below` writes (web only). A plain width goes through
 * `rem` like every design px, so the line moves with the type scale; `px(N)`
 * is that very px. `Box`, `CornerSeal`, `Text` and `Button` write this one key.
 */
export const belowQuery = (theme: Theme, range: ContainerRange): string => `${asked(range)}${rangeOf(theme, range)}`;

/** The query for everywhere an entry does NOT hold. With no such container it matches nothing, as {@link belowQuery} does. */
export const outsideQuery = (theme: Theme, range: ContainerRange): string => {
  const holds = rangeOf(theme, range);
  return `${asked(range)}not ${range.from === undefined || range.width === undefined ? holds : `(${holds})`}`;
};
