/**
 * ONE COMPONENT, READ ON EVERY SURFACE THAT PAINTS ITSELF, AT THE NUMBER EACH THEME DECLARES.
 *
 * A component's cases name what to draw; each renderer's shell draws it on its own page, card, drawer, panel and Boxes.
 */
import { cleanup, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { pageIn, readingsUnder, type Reading, type State } from './painted-words';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../tokens/brand-palette.js';
import { createUiTheme, type UiTheme } from '../../tokens/theme';

export interface Shell {
  wrap: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
  places: Record<string, (children: React.ReactNode) => React.ReactElement>;
  /** Puts every part under `root` in `state`, where the renderer writes no rule for it. */
  enter: (state: State, root: Element) => void;
}

/** What to draw, by name. A name that starts with `off` is not asked any number. */
export type Draws = Record<string, React.ReactElement>;

const MODES = ['light', 'dark'] as const;
/** The text number a theme declares, and the one for a mark beside it. */
const ASKED = [[4.5, 3], [7, 4.5]] as const;
/** A brand no white reads on. */
const PALE = '#f2c94c';

export interface Setting {
  name: string;
  theme: UiTheme;
  text: number;
  nonText: number;
}

/** Each theme the grid reads at: by day and by night, at both numbers, the package's own brand as typed and a pale one solved. */
export const SETTINGS: Setting[] = MODES.flatMap((mode) =>
  ASKED.flatMap(([text, nonText]) => {
    const contrast = { text, nonText };
    const solved = solveBrandPalette({ mode, primary: PALE, contrast });
    return [
      { name: `${mode} at ${text}, own brand`, theme: createUiTheme({ mode, contrast }), text, nonText },
      { name: `${mode} at ${text}, pale brand solved`, theme: createUiTheme({ mode, contrast, brandPalette: solved }), text, nonText },
    ];
  }),
);

export interface Row extends Reading {
  draw: string;
}

const STATES: readonly (readonly State[])[] = [[], ['hover'], ['focus-visible'], ['hover', 'active']];

/** Draws every one of `draws` in `place` and reads each word and glyph at rest, hovered, focused and pressed. */
export const readIn = (shell: Shell, { theme }: Setting, place: string, draws: Draws): Row[] => {
  const drawn = Object.entries(draws).map(([name, element]) => (
    <div key={name} data-draw={name} data-off={name.startsWith('off') ? '' : undefined}>
      {element}
    </div>
  ));
  const { unmount } = render(shell.wrap(theme, shell.places[place]?.(drawn)));
  const page = { ground: theme.palette.background.default, ink: theme.palette.text.primary };
  const rows = STATES.flatMap((states) => {
    for (const state of states) shell.enter(state, document.body);
    const painted = pageIn(states);
    return [...document.querySelectorAll('[data-draw]')].flatMap((root) => {
      const draw = [root.getAttribute('data-draw'), ...states].join(', ');
      return readingsUnder(root, page, painted).map((reading) => ({ ...reading, draw }));
    });
  });
  unmount();
  return rows;
};

/** The words and glyphs that read under `asked`, or under the most any ink reads at there. */
export const tooFaint = (rows: readonly Row[], { text, nonText }: Setting): string[] =>
  rows
    .filter(({ off }) => !off)
    .filter(({ ratio, best, mark }) => ratio < Math.min(mark ? nonText : text, best) - 0.005)
    .map(({ draw, words, ink, grounds, ratio }) => `${draw} "${words}" ${ratio.toFixed(2)}: ${ink} on ${grounds.join(' / ')}`);

/** Every word and glyph of `draws` at the theme's number, in each place and state. */
export const readsEverywhere = (shell: Shell, draws: Draws): void => {
  afterEach(cleanup);
  describe.each(SETTINGS)('$name', (setting) => {
    it.each(Object.keys(shell.places))('reads on the %s, at rest, hovered, focused and pressed', (place) => {
      const rows = readIn(shell, setting, place, draws);
      expect(rows.length).toBeGreaterThan(0);
      expect(tooFaint(rows, setting)).toEqual([]);
    });
  });
};
