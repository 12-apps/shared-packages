/**
 * The React Native twin of `held-roles.ts`: nothing to release.
 *
 * A native table's columns have the widths they are given, and a line wraps
 * inside its own, so a held piece never widens the table.
 */
import { createContext } from 'react';

/** Never read: no frame measures a native table. */
export const HeldLinesContext = createContext<null>(null);

export const useHeldRoles = (): { lines: null; frameRef: undefined } => ({ lines: null, frameRef: undefined });

export const useHeldRole = (): { released: false; lineRef: undefined } => ({ released: false, lineRef: undefined });
