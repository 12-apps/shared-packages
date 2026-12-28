import * as React from 'react';

/**
 * Whether a row has nothing to be called by: no `aria-label`, and no content
 * a screen reader could read in its place (no child, or only blank text).
 * Renderer-free: both `RowButton`s ask it.
 */
export function rowIsUnnamed(label: string | undefined, children: React.ReactNode): boolean {
  if (label !== undefined && label.trim() !== '') return false;
  return React.Children.toArray(children).every((child) => typeof child === 'string' && child.trim() === '');
}

const UNNAMED =
  'RowButton: no `aria-label` and no content leaves the button unnamed. ' +
  'Give it content a screen reader can read, or an `aria-label`.';

/**
 * A row with no `aria-label` is named by its content. With neither, the button
 * has no name at all: said once per row, in development only.
 */
export function useUnnamedRowWarning(label: string | undefined, children: React.ReactNode): void {
  const unnamed = rowIsUnnamed(label, children);
  React.useEffect(() => {
    const development = typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';
    // eslint-disable-next-line no-console -- a config warning has no other channel.
    if (unnamed && development) console.warn(UNNAMED);
  }, [unnamed]);
}
