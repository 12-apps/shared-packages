import * as React from 'react';

import type { TableProps } from './Table.types';
import { OnPageTheme } from '../../../provider/PageTheme';

/** The variants that paint the page's paper under their rows; the others show what the table stands on. */
const PAPER_VARIANTS: ReadonlyArray<TableProps['variant']> = ['default', 'striped'];

export function TablePaper({ variant, children }: Pick<TableProps, 'variant' | 'children'>): React.JSX.Element {
  return <OnPageTheme paper={PAPER_VARIANTS.includes(variant)}>{children}</OnPageTheme>;
}
