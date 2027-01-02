/** What is still empty beside a mark that tells a state: it shows on any ground, and stays quieter than the mark (FUT-8236). */
import { expect } from 'vitest';

import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

const LEVELS = [
  { text: 4.5, nonText: 3 },
  { text: 7, nonText: 4.5 },
];

/** A stock theme, and one solved for a brand, whose tints are colours of their own. */
export const TRACK_THEMES: [string, UiTheme][] = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast): [string, UiTheme][] => [
    [`stock ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast })],
    [
      `solved ${mode} at ${contrast.text}`,
      createUiTheme({ mode, contrast, brandPalette: solveBrandPalette({ mode, primary: '#C2410C', secondary: '#0E7490', contrast }) }),
    ],
  ]),
);

/** The least an unfilled track differs from its ground. */
const SEEN = 1.05;

/** `track` shows on every one of `grounds`, and `mark` is louder there. */
export const expectTrackShown = (track: string, mark: string, grounds: readonly string[], where: string): void => {
  for (const ground of grounds) {
    const [drawn = track] = paintedOver([track], [ground]);
    const empty = worstRatio(drawn, [ground], 21);
    expect(empty, `${where}: ${track} on ${ground} shows`).toBeGreaterThanOrEqual(SEEN);
    expect(empty, `${where}: ${track} on ${ground} is quieter than ${mark}`).toBeLessThan(worstRatio(mark, [ground], 21));
  }
};
