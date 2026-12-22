import type { CSSObject } from '@mui/material/styles/index.js';
import * as React from 'react';

import { inkOn, isTranslucent } from '../tokens/hold-contrast';

/**
 * The ink of the GRADIENT card a node sits on, `null` off one (FUT-8028). Only
 * a `Text` (natively an `Icon` too) that states no colour reads it. What lays
 * its own ground inside the card (a nested card, a `Box` with `bg`, a dialog)
 * sets `null`, so the brand's ink never lands on paper.
 */
export const CardInkContext = React.createContext<string | null>(null);

/** Grounds that let the card through, so its ink still reads on them. */
const SEE_THROUGH = new Set(['transparent', 'selected', 'hover']);

/** The card's ink for what a box holds: `null` once the box lays an opaque `bg` of its own. */
export function useCardInkOn({ bg, tint }: { bg?: string; tint?: unknown }): string | null {
  const ink = React.useContext(CardInkContext);
  return bg === undefined || tint !== undefined || SEE_THROUGH.has(bg) ? ink : null;
}

/** `node` on a ground of its own (a paper, a dialog) inside a card: its ink is the page's again. */
export const offCard = (node: React.ReactNode): React.JSX.Element =>
  React.createElement(CardInkContext.Provider, { value: null }, node);

/**
 * The theme a FILLED button reads on a gradient card. A see-through role there
 * lies over the card's own see-through brand, a ground no ink was chosen for,
 * so it is painted opaque, in the colour it makes over the card, and the button
 * holds that pair like any other. An opaque role is itself.
 */
export function themeOnCard<T extends { palette: { background: { paper: string }; primary: { main: string } } }>(theme: T): T {
  const { background, primary } = theme.palette;
  const card = inkOn(primary.main, background.paper);
  const opaque = (role: unknown): unknown => {
    const shades = role as { main: string; light: string; dark: string };
    if (typeof shades?.main !== 'string' || !isTranslucent(shades.main)) return role;
    const [main, light, dark] = [shades.main, shades.light, shades.dark].map((shade) => inkOn(shade, card));
    return { ...shades, main, light, dark, hover: undefined };
  };
  return { ...theme, palette: Object.fromEntries(Object.entries(theme.palette).map(([name, role]) => [name, opaque(role)])) };
}

/**
 * What a SEE-THROUGH button (outline, ghost, text, glass) paints on a gradient
 * card. Its label is read on the card's fill, not on the page its own ink was
 * held for, so it writes the card's ink, with an edge of the same ink where it
 * lays no ground.
 */
export function inkedOnCard(styles: CSSObject, ink: string | null | undefined): CSSObject {
  if (!ink) return styles;
  const own = { color: ink, ...(styles.backgroundColor === 'transparent' ? { borderColor: ink } : {}) };
  return { ...styles, ...own, '&:hover': { ...(styles['&:hover'] as CSSObject), ...own }, '&.active': { ...(styles['&.active'] as CSSObject), ...own } };
}
