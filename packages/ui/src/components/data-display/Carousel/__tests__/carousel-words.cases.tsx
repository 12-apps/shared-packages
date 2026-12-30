import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { wordsIn } from '../../../layout/Box/__tests__/Box.fill-words.cases';
import { READS_FOR_SURE } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

/** A grey with a trace of blue, neither light nor dark. */
const NEAR_GREY = '#8b8b92';

const FILLS = [
  ['primary', 'primary', undefined],
  ['danger', 'danger', undefined],
  ['a near-grey', 'primary', NEAR_GREY],
] as const;
const SETTINGS = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => FILLS.map(([name, bg, primary]) => [name, mode, text, bg, primary] as const)));

export type Fill = 'primary' | 'danger';

interface Renderer {
  name: 'web' | 'native';
  /** Every look the Carousel has, each around one slide of words, and how many words it draws. */
  looks: Readonly<Record<string, React.ReactElement>>;
  words: number;
  /** Looks that stand the words on a ground of their own: a slide's card, a photo. */
  own: Readonly<Record<string, React.ReactElement>>;
  /** `children` in a `Box` with the test id `box`, on `fill` or on the page. */
  boxed: (theme: UiTheme, children: React.ReactNode, fill?: Fill) => React.ReactElement;
  /** What the look paints under its words over `ground`, where no computed style tells it: each colour it may have. */
  grounds?: (look: string, theme: UiTheme, ground: string) => readonly string[];
}

/** What is wrong with `ink`, or nothing: where neither black nor white reaches the number, no ink may read lower than the better of the two. */
const faultOf = (ink: string, on: readonly string[], asked: number): string | undefined => {
  const lowest = (color: string): number => Math.min(...on.map((ground) => exactSeen(color, ground)));
  const read = lowest(ink) * READS_FOR_SURE;
  return read >= asked || read >= Math.max(lowest('#000000'), lowest('#ffffff')) ? undefined : `${ink} on ${on.join()} reads ${lowest(ink).toFixed(2)}, asked ${asked}`;
};

/** A slide's words in a filled `Box` read at the theme's `text` number on what is painted under them (FUT-9367). */
export function carouselWordsCases({ name, looks, words, own, boxed, grounds = (_look, _theme, ground) => [ground] }: Renderer): void {
  const drawn = (theme: UiTheme, carousel: React.ReactNode, fill?: Fill) => {
    // The page's body ink, which MUI's baseline gives the document.
    const found = wordsIn(render(<div style={{ color: theme.palette.text.primary }}>{boxed(theme, carousel, fill)}</div>).getByTestId('box'));
    cleanup();
    return found;
  };

  describe.each(Object.keys(looks))(`the words of a Carousel, ${name}, %s`, (look) => {
    it.each(SETTINGS)('read inside a Box filled with %s, %s, at %s', (_, mode, text, bg, primary) => {
      const theme = createUiTheme({ mode, contrast: { text }, ...(primary && { palette: { primary } }) });
      const found = drawn(theme, looks[look], bg);
      expect(found).toHaveLength(words);
      const faults = found.map((word) => [word.text, faultOf(word.ink, grounds(look, theme, word.ground), text)]);
      expect(faults.filter(([, fault]) => fault)).toEqual([]);
    });
  });

  describe(`a Carousel with a ground of its own, ${name}`, () => {
    it.each(Object.keys(own).flatMap((look) => (['light', 'dark'] as const).map((mode) => [look, mode] as const)))('%s draws in a filled Box the inks it has on the page: %s', (look, mode) => {
      const theme = createUiTheme({ mode, palette: { primary: NEAR_GREY } });
      const inks = (fill?: Fill): string[] => drawn(theme, own[look], fill).map(({ text, ink }) => `${text}: ${ink}`);
      expect(inks().length).toBeGreaterThan(1);
      expect(inks('primary')).toEqual(inks());
    });
  });
}
