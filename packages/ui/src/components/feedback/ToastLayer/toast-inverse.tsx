/**
 * The toast's one look: the INVERSE surface — a near-black card on a light
 * screen, a near-white one on a dark screen. It is the tooltip's ground
 * (`neutralTones(theme).inverseSurface`), so a toast reads as "about the page"
 * rather than "part of it", whatever the page under it is painted in.
 *
 * The subtree is re-themed, not re-coloured: `InverseTheme` hands everything
 * inside the card a palette whose text, background and divider are the
 * inverse ones, so a library `Text`, `Button` or `Icon` placed in a toast by a
 * host reads correctly without the host knowing it sits on black.
 */
import { ThemeProvider, keyframes, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { inverseColors, inverseInks, turnedMode } from './toast-inverse.core';
import { TOAST_SURFACE } from './ToastLayer.metrics';
import { onPage } from '../../../platform/on-page';
import { alpha } from '../../../tokens/color';
import { shadowInk } from '../../../tokens/ink';
import { backOnPage } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';

/** The outer theme with its palette turned over for the inverse ground. */
export function inverseTheme(outer: Theme): Theme {
  const { ground, ink } = inverseColors(outer);
  const inks = inverseInks(ink);
  return {
    ...outer,
    palette: {
      ...outer.palette,
      mode: turnedMode(outer),
      text: { ...outer.palette.text, ...inks.text },
      background: { ...outer.palette.background, default: ground, paper: ground },
      divider: inks.divider,
      action: { ...outer.palette.action, ...inks.action },
    },
  };
}

/** Everything inside reads the inverse palette. */
export function InverseTheme({ children }: { children: React.ReactNode }): React.JSX.Element {
  const outer = useTheme();
  const theme = React.useMemo(() => inverseTheme(backOnPage(outer)), [outer]);
  // MUI lays a nested theme over the one around it, so the fill of a filled `Box` leaves that one too.
  return onPage(<ThemeProvider theme={theme}>{children}</ThemeProvider>);
}

/** An animation that a reader who asks for less motion never sees. */
export const moving = (animation: string) => ({
  animation,
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
});

const enter = (theme: Theme) =>
  keyframes({
    from: { opacity: 0, transform: `translateY(${rem(theme, TOAST_SURFACE.enterFromY)})` },
    to: { opacity: 1, transform: 'none' },
  });

/**
 * The card's frame, shared by the packaged toast and a host's own body
 * (`ToastSurface`). Buttons inside take the card's ink: a brand-coloured text
 * button on near-black is the low-contrast case this look exists to avoid.
 */
export function toastSurfaceSx(theme: Theme): Record<string, unknown> {
  const { ground, ink } = inverseColors(theme);
  const { radius, shadow, focusRing, enterMs } = TOAST_SURFACE;
  return {
    bgcolor: ground,
    color: ink,
    borderRadius: rem(theme, radius),
    boxShadow: `${rems(theme, 0, shadow.y, shadow.blur)} ${shadowInk(theme, shadow.alpha)}`,
    pointerEvents: 'auto',
    '& .MuiButton-root:not(.Mui-disabled)': { color: ink, borderColor: alpha(ink, 0.48) },
    '& .MuiButton-root.Mui-disabled': { color: alpha(ink, 0.4), borderColor: alpha(ink, 0.2) },
    // MUI's ripple alone is faint on near-black: a keyboard focus gets a ring
    // in the card's ink.
    '& .Mui-focusVisible': {
      outline: `${rem(theme, focusRing.width)} solid ${ink}`,
      outlineOffset: rem(theme, focusRing.offset),
    },
    ...moving(`${enter(theme)} ${enterMs}ms ease-out`),
  };
}
