import { useEffect } from 'react';

import type { TableBaseProps } from './Table.base';

/** `fixedColumns`' rule, shared by the web and the native build. */
type FixedColumns = TableBaseProps['fixedColumns'];

/** Whether the first shown column stays while the others scroll sideways. */
export const fixesFirstColumn = (fixed: FixedColumns): boolean => (fixed?.left ?? 0) >= 1;

/** Whether more is asked than the first column on the left. */
export const asksForMoreFixed = (fixed: FixedColumns): boolean => (fixed?.left ?? 0) > 1 || (fixed?.right ?? 0) > 0;

const UNSUPPORTED =
  'Table: `fixedColumns` fixes the first column only (`{ left: 1 }`). ' +
  'A `left` above 1 fixes that one column, and `right` fixes none.';

/** Says once per table, in development only, that a `fixedColumns` it was given is not drawn as asked. */
export function useFixedColumnsWarning(fixed: FixedColumns): void {
  const more = asksForMoreFixed(fixed);
  useEffect(() => {
    const development = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
    // eslint-disable-next-line no-console -- a config warning has no other channel.
    if (more && development) console.warn(UNSUPPORTED);
  }, [more]);
}
