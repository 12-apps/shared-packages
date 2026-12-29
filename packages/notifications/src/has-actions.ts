import type { ReactNode } from 'react';

/** `null`, `undefined` and booleans draw nothing: the row stays as it was. */
export function hasActions(actions: ReactNode): boolean {
  return actions !== null && actions !== undefined && typeof actions !== 'boolean';
}
