import { alpha } from './color';
import { inkFor, type InkTheme } from './ink-for';

/** How much of a colour its tint keeps. */
export const TINT_SHARE = 0.1;

/**
 * A colour as the tint under a chosen option, on either renderer: a tenth of its `main`, and its
 * dark step held at the theme's text contrast on that tint.
 */
export function tintOf(theme: InkTheme, { main, dark }: { main: string; dark: string }): { ground: string; ink: string } {
  const ground = alpha(main, TINT_SHARE);
  return { ground, ink: inkFor(theme, { ink: dark, on: [ground] }) };
}
