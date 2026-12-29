import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { FEW_SEEDS, READS_FOR_SURE } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor, isReadable } from '../../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

/** One word on the screen: its ink, and the colour under it. */
export interface Word {
  text: string;
  ink: string;
  ground: string;
}

/** How much of `color` is painted: nothing for one that is not stated, or that MUI's plain button names by a variable it leaves empty. */
const shareOf = (color: string): number => (!isReadable(color) ? 0 : (decomposeColor(color).values[3] ?? 1));

/** What lies under `element`: every see-through ground up to the first opaque one, laid on it. */
const groundUnder = (element: Element): string => {
  const layers: string[] = [];
  for (let at: Element | null = element; at; at = at.parentElement) {
    const { backgroundColor } = getComputedStyle(at);
    if (shareOf(backgroundColor) > 0) layers.push(backgroundColor);
    if (shareOf(backgroundColor) >= 1) break;
  }
  return layers.reduceRight((under, layer) => (shareOf(layer) >= 1 ? layer : blend(under, alpha(layer, 1), shareOf(layer))), '#ffffff');
};

/** The variable a `var()` names, as `style` states it. */
const named = (style: CSSStyleDeclaration, color: string): string => {
  const [, name] = /^var\((--[\w-]+)\)$/u.exec(color) ?? [];
  return name === undefined ? color : style.getPropertyValue(name);
};

/** The ink `element` is written in: one that only says `inherit` has its parent's, and so has a button reset by `all: unset`, which jsdom does not read. */
const inkOf = (element: Element): string => {
  const style = getComputedStyle(element);
  const color = named(style, style.color);
  return ['inherit', 'buttontext'].includes(color) && element.parentElement ? inkOf(element.parentElement) : color;
};

/** Every word drawn inside `root`, a field's own value among them; the bubble over a slider's thumb is a ground of its own. */
export const wordsIn = (root: Element): Word[] =>
  [...root.querySelectorAll('*')]
    .filter((element) => element.tagName !== 'STYLE' && !element.closest('.MuiSlider-valueLabel') && ([...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) || element.tagName === 'TEXTAREA'))
    .map((element) => ({ text: element.textContent ?? '', ink: inkOf(element), ground: groundUnder(element) }));

const faultsIn = (words: readonly Word[], asked: number): string[] =>
  words.filter(({ ink, ground }) => exactSeen(ink, ground) * READS_FOR_SURE < asked).map(({ text, ink, ground }) => `"${text}": ${ink} on ${ground} reads ${exactSeen(ink, ground).toFixed(2)}`);

const inksOf = (words: readonly Word[]): string[] => words.map(({ text, ink }) => `${text}: ${ink}`);

const BRANDS = [undefined, '#d8337b', '#e1276d', '#6465f1', ...FEW_SEEDS] as const;
const THEMES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 3.5].flatMap((brand) => BRANDS.map((primary) => [mode, brand, primary ?? 'default', primary] as const)));

/** The brand's fill, at either step of it. */
interface Fill {
  bg: 'primary';
  bgStep?: 'main' | 'solid';
}

interface Renderer {
  name: 'web' | 'native';
  /** `children` inside a `Box` with the test id `box`, on that `fill` or on the page, under `theme`. */
  boxed: (theme: UiTheme, children: React.ReactNode, fill?: Fill) => React.ReactElement;
  /** The controls whose label stands straight on the fill. */
  labels: React.ReactNode;
  /** How many words {@link labels} draws: one that is not found is not judged. */
  words: number;
  /** The parts that paint the page's paper under their words. */
  papers: Readonly<Record<string, React.ReactElement>>;
}

/** A word inside a filled `Box` reads at the theme's number, and a part that paints its own paper in there keeps its own words (FUT-8028). */
export function fillWordsCases({ name, boxed, labels, words, papers }: Renderer): void {
  const drawnFor = (theme: UiTheme, children: React.ReactNode, fill?: Fill): Word[] => {
    const words = wordsIn(render(boxed(theme, children, fill)).getByTestId('box'));
    cleanup();
    return words;
  };

  describe(`the words inside a filled Box, ${name} (FUT-8028)`, () => {
    it.each(THEMES)('a plain label reads at the number the theme declares for a brand: %s, %s, %s', (mode, brand, _, primary) => {
      const theme = createUiTheme({ mode, contrast: { brand }, ...(primary && { palette: { primary } }) });
      for (const bgStep of brand === 4.5 ? (['main', 'solid'] as const) : (['main'] as const)) {
        const drawn = drawnFor(theme, labels, { bg: 'primary', bgStep });
        expect(drawn).toHaveLength(words);
        expect(faultsIn(drawn, brand), bgStep).toEqual([]);
      }
    });

    // Its paper may be a gradient, or a sibling under the words, which no computed style tells: the inks it has on the page do.
    it.each(Object.keys(papers))('%s keeps on its own paper the inks it has on the page', (part) => {
      for (const [mode, primary] of [['dark', '#d8337b'], ['light', '#1b2a4a']] as const) {
        const theme = createUiTheme({ mode, palette: { primary } });
        const onFill = drawnFor(theme, papers[part], { bg: 'primary' });
        expect(onFill.length).toBeGreaterThan(0);
        expect(inksOf(onFill), `${mode}, ${primary}`).toEqual(inksOf(drawnFor(theme, papers[part])));
      }
    });
  });
}
