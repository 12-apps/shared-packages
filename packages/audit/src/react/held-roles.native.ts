/**
 * The React Native twin of `held-roles.ts`: nothing measured, nothing to let go.
 *
 * A device's columns have the widths they are given and a line wraps inside
 * its own, so a piece longer than its column would break inside the role. Only
 * the role is held here (`roleAlone`), which its column has room for.
 */
import { createContext } from 'react';

/** Never read: no frame measures a native table. */
export const HeldLinesContext = createContext<null>(null);

export const useHeldRoles = (): { lines: null; frameRef: undefined } => ({ lines: null, frameRef: undefined });

export const useHeldRole = (): { released: false; roleAlone: true; lineRef: undefined } => ({
  released: false,
  roleAlone: true,
  lineRef: undefined,
});
