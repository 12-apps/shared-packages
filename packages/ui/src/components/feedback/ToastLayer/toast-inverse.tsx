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
import { ThemeProvider, alpha, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { TOAST_INVERSE_ALPHA, TOAST_SURFACE } from './ToastLayer.metrics';
import { neutralTones, shadowInk } from '../../../tokens/ink';
import { contrastText } from '../../../tokens/ink-over';
import { rem, rems } from '../../../tokens/relative';

/** The card's ground and its ink, for the screen's mode. */
export function inverseColors(theme: Theme): { ground: string; ink: string } {
  const tones = neutralTones(theme);
  const ground = theme.palette.mode === 'dark' ? tones.surface : tones.inverseSurface;
  return { ground, ink: contrastText(ground) };
}

/** The outer theme with its palette turned over for the inverse ground. */
export function inverseTheme(outer: Theme): Theme {
  const { ground, ink } = inverseColors(outer);
  return {
    ...outer,
    palette: {
      ...outer.palette,
      mode: outer.palette.mode === 'dark' ? 'light' : 'dark',
      text: {
        ...outer.palette.text,
        primary: ink,
        secondary: alpha(ink, TOAST_INVERSE_ALPHA.secondary),
        disabled: alpha(ink, TOAST_INVERSE_ALPHA.disabledText),
      },
      background: { ...outer.palette.background, default: ground, paper: ground },
      divider: alpha(ink, TOAST_INVERSE_ALPHA.divider),
      action: {
        ...outer.palette.action,
        active: ink,
        hover: alpha(ink, TOAST_INVERSE_ALPHA.hover),
        selected: alpha(ink, TOAST_INVERSE_ALPHA.selected),
        focus: alpha(ink, TOAST_INVERSE_ALPHA.focus),
        disabled: alpha(ink, TOAST_INVERSE_ALPHA.disabled),
        disabledBackground: alpha(ink, TOAST_INVERSE_ALPHA.disabledBackground),
      },
    },
  };
}

/** Everything inside reads the inverse palette. */
export function InverseTheme({ children }: { children: React.ReactNode }): React.JSX.Element {
  const outer = useTheme();
  const theme = React.useMemo(() => inverseTheme(outer), [outer]);
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}

/**
 * The card's frame, shared by the packaged toast and a host's own body
 * (`ToastSurface`). Buttons inside take the card's ink: a brand-coloured text
 * button on near-black is the low-contrast case this look exists to avoid.
 */
export function toastSurfaceSx(theme: Theme): Record<string, unknown> {
  const { ground, ink } = inverseColors(theme);
  const { radius, shadow, focusRing } = TOAST_SURFACE;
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
  };
}
