/**
 * THE PAINTS NO WORD STANDS FOR (a line, a ring, a glow, a ground, a state's wash), READ ON THE PART THAT WEARS THEM.
 *
 * `readsEverywhere` reads words and glyphs; here a component's table names each other paint, where it is worn, and the
 * theme's own colour it must be. A mark is held to the theme's number on what lies around it too.
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS, type Setting, type Shell } from './contrast-grid';
import { coloursOf, lineOn, pageIn, type Pseudo, type State } from './painted-words';
import { exactSeen } from '../../tokens/__tests__/measure';
import { decomposeColor } from '../../tokens/color';
import type { UiTheme } from '../../tokens/theme';

export const BORDER = ['border', 'border-color', 'border-top-color'] as const;
export const GROUND = ['background', 'background-color', 'background-image'] as const;
export const OUTLINE = ['outline', 'outline-color'] as const;
export const SHADOW = ['box-shadow'] as const;

export interface Worn {
  /** What is drawn: a name in the table's `draws`. */
  on: string;
  /** Where its theme is heard: an `Inside` of this name among what is drawn. The one around what is drawn when left out. */
  inside?: string;
  /** The part that wears the paint: a selector, or how to find it from what is drawn when none names it. */
  part: string | ((drawn: Element | null) => Element | null | undefined);
  /** The properties it is written with, any of them. */
  by: readonly string[];
  /** The colours it must be, by the theme around what is drawn, or by the one a `Probe` stands in. */
  is: (theme: UiTheme) => string | readonly string[];
  state?: State;
  pseudo?: Pseudo;
  /** Held to the theme's number for a mark on what lies around it. */
  mark?: boolean | ((theme: UiTheme) => string);
}

/** Hears the theme where it stands, under a name. */
export type Inside = React.ComponentType<{ as: string }>;

interface Wardrobe {
  draws: (At: Inside) => Record<string, React.ReactElement>;
  /** What is clicked first, for a part that opens. */
  opens?: string;
  wears: Record<string, Worn>;
}

const PLACES = ['page', 'filled Box', 'tinted Box'] as const;
const STATES: readonly (State | undefined)[] = [undefined, 'hover', 'focus-visible', 'active'];

/** One spelling for a colour: a sheet writes `#fff`, an inline style `rgb(255, 255, 255)`, and react-native-web keeps a share as a byte. */
const plain = (color: string): string => {
  if (color === 'transparent') return '0 0 0 0';
  const [r = 0, g = 0, b = 0, share = 1] = decomposeColor(color).values;
  return [r, g, b, Number((Math.round(share * 255) / 255).toFixed(2))].map((value, i) => (i < 3 ? Math.round(value) : value)).join(' ');
};
const spelled = (colours: readonly string[]): string => colours.map(plain).join(' / ');

/** Every paint of `wears` is the one its theme names, in each setting, on the page and on a filled and a tinted Box. */
export const wearsItsPaints = (shell: Shell, useTheme: () => unknown, { draws, opens, wears }: Wardrobe): void => {
  const heard = new Map<string, UiTheme>();
  const At: Inside = ({ as }) => {
    heard.set(as, useTheme() as UiTheme);
    return null;
  };
  const drawn = Object.entries(draws(At)).map(([name, element]) => (
    <div key={name} data-wears={name}>
      <At as={name} />
      {element}
    </div>
  ));

  /** What is wrong with one paint, if anything. */
  const wrongWith = ({ theme, nonText }: Setting, { on, inside = on, part, by, is, state, pseudo, mark }: Worn): string | undefined => {
    const drawing = document.querySelector(`[data-wears="${on}"]`);
    const wearer = typeof part === 'string' ? (drawing?.querySelector(part) ?? document.querySelector(part)) : part(drawing);
    const around = heard.get(inside);
    if (!wearer || !around) return 'not drawn';
    const states: State[] = state === 'active' ? ['hover', 'active'] : state ? [state] : [];
    const painted = pageIn(states, pseudo);
    // A paint in `currentColor` is the ink the part's word is in.
    const worn = coloursOf(painted.stated(wearer, ...by)?.replace(/currentcolor/giu, painted.inherited(wearer, 'color') ?? ''));
    const asked = [is(around)].flat();
    if (spelled(worn) !== spelled(asked)) return `${worn.join(' / ') || 'nothing'}, not ${asked.join(' / ')}`;
    if (!mark) return undefined;
    const grounds = typeof mark === 'function' ? [mark(around)] : lineOn(wearer, theme.palette.background.default, by, states).grounds;
    const reads = Math.min(...worn.flatMap((ink) => grounds.map((ground) => exactSeen(ink, ground))));
    return reads < nonText - 0.005 ? `${reads.toFixed(2)}, under ${nonText}` : undefined;
  };

  afterEach(cleanup);
  describe.each(SETTINGS)('the paints no word stands for, $name', (setting) => {
    it.each(PLACES)("are the theme's on the %s", (place) => {
      heard.clear();
      render(shell.wrap(setting.theme, shell.places[place]?.(drawn)));
      const opener = opens ? document.querySelector(opens) : null;
      if (opener) fireEvent.click(opener);
      const wrong = STATES.flatMap((state) => {
        if (state) shell.enter(state, document.body);
        return Object.entries(wears)
          .filter(([, worn]) => worn.state === state)
          .map(([name, worn]) => [name, wrongWith(setting, worn)])
          .filter(([, why]) => why !== undefined)
          .map((pair) => pair.join(': '));
      });
      expect(wrong).toEqual([]);
    });
  });
};
