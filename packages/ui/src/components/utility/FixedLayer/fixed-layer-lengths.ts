import { useTheme } from '@mui/material/styles/index.js';

import { useUiTheme } from '../../../provider/use-ui-theme';
import type { BoxPx } from '../../layout/Box/box-px';
import { lengthCss } from '../../layout/Box/box-px-css';

/** A computed CSS length's number; 0 for one that is none. */
export function computedLength(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The px a `maxWidth` in rem or px measures, to set it against the column's own px; none: no limit. */
export function widestPx(maxWidth: string | undefined): number {
  if (maxWidth === undefined) return Infinity;
  const root = maxWidth.endsWith('rem') ? computedLength(window.getComputedStyle(document.documentElement).fontSize) || 16 : 1;
  return computedLength(maxWidth) * root;
}

/** `units` of the theme's spacing as a CSS length; `''` for none. */
export function useMarginLength(units: number): string {
  const theme = useUiTheme();
  return units ? `${theme.spacing(units)}px` : '';
}

/** A `maxWidth` or a `radius` as a CSS length, read as `Box`'s `maxWidth`; none stays none. */
export function useBoxLength(length: number | BoxPx | undefined): string | undefined {
  const theme = useTheme();
  return length === undefined ? undefined : lengthCss(theme, length);
}

/** The `offset` as a CSS length, the page's own variable first; `''` for none. */
export function useOffsetLength(offset: number | undefined, variable: string | undefined): string {
  const theme = useUiTheme();
  if (offset === undefined) return '';
  const own = `${theme.spacing(offset)}px`;
  return variable ? `var(${variable}, ${own})` : own;
}
