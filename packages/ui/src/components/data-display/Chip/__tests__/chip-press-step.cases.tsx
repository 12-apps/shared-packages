import { expect } from 'vitest';

import { COLOURS, groundsOf, lowest, MODES, within } from './chip-outlined-ink.cases';
import type { ChipLook } from '../Chip.paint';
// `.js`, spelled out, for the reason `chip-outlined-ink.cases` gives.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';

/** The colours a chip is drawn in, as the renderer writes them: read from the page, never from the chip's own table. */
export interface Drawn {
  ground: string;
  words: string;
  icon: string;
  glyph: string;
  border?: string;
}

/** An everyday brand, and a pale and a deep one, whose `main` hardly shows on a light and on a dark page. */
const BRANDS = ['#6366F1', '#F8D7A8', '#1B263B'] as const;
export const STEP_CASES = MODES.flatMap((mode) => ([[4.5, 3], [7, 4.5]] as const).flatMap(([text, nonText]) => BRANDS.map((primary) => ({ mode, text, nonText, primary }))));

/** A theme whose tints are opaque colours, which no alpha strengthens. */
export const solvedAt = ({ mode, text, nonText, primary }: (typeof STEP_CASES)[number]): UiTheme =>
  createUiTheme({ brandPalette: solveBrandPalette({ mode, primary, contrast: { text, nonText } }) });

/** Every tinted chip. A filled one in a colour steps as a Button does, and is held to that elsewhere. */
export const STEP_LOOKS: readonly ChipLook[] = [
  ...COLOURS.flatMap((color): ChipLook[] => [{ variant: 'soft', color }, { variant: 'outlined', color, selected: true }]),
  { variant: 'filled', color: 'neutral' },
];

/** The least a ground moves for the eye to see it; the 14% to 22% of an indigo tint moves it by 1.10. */
const SEEN = 1.05;
/** Past this it is no longer a step but another chip. */
const LOUD = 1.4;

/** Held down or hovered, the ground is seen to move, and everything on it still reads at what the theme declares. */
export function expectSeenStep(theme: UiTheme, rest: Drawn, pressed: Drawn, what: string): void {
  const { text, nonText } = resolveContrast(theme.contrast);
  const step = exactSeen(pressed.ground, rest.ground);
  expect(step, `${what}: ${rest.ground} to ${pressed.ground}`).toBeGreaterThanOrEqual(SEEN);
  expect(step, `${what}: ${rest.ground} to ${pressed.ground}`).toBeLessThanOrEqual(LOUD);
  const grounds = groundsOf(theme, pressed.ground);
  expect(lowest(pressed.words, grounds), `${what} words`).toBeGreaterThanOrEqual(within(theme, text, grounds));
  for (const part of ['icon', 'glyph', 'border'] as const) {
    const ink = pressed[part];
    if (ink !== undefined) expect(lowest(ink, grounds), `${what} ${part}`).toBeGreaterThanOrEqual(within(theme, nonText, grounds));
  }
}
