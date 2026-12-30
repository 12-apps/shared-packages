import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { FEW_SEEDS, READS_FOR_SURE } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor, isReadable } from '../../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { wordsIn } from '../../Box/__tests__/Box.fill-words.cases';
import { ON_THE_CARD, ROW, UNTOLD, UNTOLD_OVERLAYS } from './Card.gradient.untold';

type State = 'rest' | 'pressed';

const STATES: readonly State[] = ['rest', 'pressed'];

/** A see-through Button as it is painted: its label, its line, and the wash it lays on the Card. */
export interface PaintedButton {
  ink: string;
  edge?: string;
  wash?: string;
}

export interface DrawnCard {
  name: 'web' | 'native';
  /** A `gradient` Card with the test id `gradient` around `children`. */
  boxed: (theme: UiTheme, children: React.ReactNode) => React.ReactElement;
  /** The stops the Card paints. */
  stopsOf: (card: HTMLElement, theme: UiTheme, state: State) => string[];
}

interface Renderer extends DrawnCard {
  /** Words the Card's own slots and every typography part write. */
  words: React.ReactNode;
  wordCount: number;
  /** Icons in every colour, each an `svg`. */
  icons: React.ReactNode;
  iconCount: number;
  buttons: (theme: UiTheme) => React.ReactElement;
  /** Each see-through Button drawn by {@link buttons}, by its test id. */
  buttonOf: (card: HTMLElement, id: string, theme: UiTheme, state: State) => PaintedButton;
  /** Surfaces nobody told about the Card, each with words of its own on its own paper. */
  papers: Readonly<Record<string, React.ReactElement>>;
}

export const SEE_THROUGH = ['outline', 'ghost', 'text', 'glass'] as const;
export const BUTTON_COLORS = ['primary', 'secondary', 'neutral', 'danger', 'success'] as const;

/** The two brands: the package's own, then each seed beside one far from it. */
const BRANDS: readonly (readonly [string, string] | undefined)[] = [undefined, ...FEW_SEEDS.map((seed, i) => [seed, FEW_SEEDS[(i + 5) % FEW_SEEDS.length] as string] as const)];
const SETTINGS = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => [mode, text] as const));

/** What is wrong with the Card under each pair of brands, each fault after its pair. */
const wrongIn = (mode: 'light' | 'dark', text: number, faultsOf: (theme: UiTheme) => string[], brandsOf = BRANDS): string[] =>
  brandsOf.flatMap((brands) => {
    const found = faultsOf(themeOf(mode, text, brands));
    cleanup();
    return found.map((fault) => `${brands?.join(' to ') ?? 'default'} · ${fault}`);
  });

/** What a mark is asked for where words are asked for `text`. */
const markOf = (text: number): number => (text === 7 ? 4.5 : 3);

const themeOf = (mode: 'light' | 'dark', text: number, brands: (typeof BRANDS)[number]): UiTheme =>
  createUiTheme({ mode, contrast: { text, brand: text, nonText: markOf(text) }, ...(brands && { palette: { primary: brands[0], secondary: brands[1] } }) });

/** Every colour between the stops, in tenths. */
const along = (stops: readonly string[]): string[] =>
  stops.flatMap((stop, i) => (i === 0 ? [stop] : Array.from({ length: 10 }, (_, step) => blend(stops[i - 1] as string, stop, (step + 1) / 10))));

const laidOn = (grounds: readonly string[], wash: string | undefined): string[] => {
  if (wash === undefined || !isReadable(wash)) return [...grounds];
  const share = decomposeColor(wash).values[3] ?? 1;
  return grounds.map((ground) => blend(ground, alpha(wash, 1), share));
};

/** The lowest `ink` reads on `grounds`; a colour the package rounds may be 2% under. */
const reads = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground))) * READS_FOR_SURE;

/** What is under `asked`, unless black and white miss it there too (a mid-tone run at 7): then what reads under the better of them. */
const faults = (what: string, ink: string, grounds: readonly string[], asked: number): string[] => {
  const read = reads(ink, grounds);
  const best = Math.max(reads('#000000', grounds), reads('#ffffff', grounds));
  return read >= Math.min(asked, best) ? [] : [`${what}: ${ink} reads ${read.toFixed(2)} on ${grounds[0]}…, asked ${asked}`];
};

const drawIn = (boxed: DrawnCard['boxed']) => (theme: UiTheme, children: React.ReactNode): HTMLElement => render(boxed(theme, children)).getByTestId('gradient');

export function gradientCardCases({ name, boxed, stopsOf, words, wordCount, icons, iconCount, buttons, buttonOf, papers }: Renderer): void {
  const drawn = drawIn(boxed);

  describe(`what stands on a gradient Card, ${name} (FUT-8193)`, () => {
    it.each(SETTINGS)('every word reads at the number the theme declares, at rest and pressed: %s, %s', (mode, text) => {
      expect(wrongIn(mode, text, (theme) => {
        const card = drawn(theme, words);
        const all = wordsIn(card);
        const run = [...along(stopsOf(card, theme, 'rest')), ...along(stopsOf(card, theme, 'pressed'))];
        expect(all).toHaveLength(wordCount);
        return all.flatMap((word) => faults(word.text, word.ink, run, text));
      })).toEqual([]);
    });

    it.each(SETTINGS)('its stops hold the theme\'s contrast under the Card\'s own ink: %s, %s', (mode, text) => {
      expect(wrongIn(mode, text, (theme) => {
        const card = drawn(theme, 'word');
        const ink = wordsIn(card)[0]?.ink ?? wordsIn(card.parentElement as Element)[0]?.ink ?? '';
        return STATES.flatMap((state) => {
          const read = reads(ink, along(stopsOf(card, theme, state)));
          return read >= text ? [] : [`${state}: ${ink} reads ${read.toFixed(2)}, asked ${text}`];
        });
      })).toEqual([]);
    });

    it.each(SETTINGS)('every icon reads at the number for a mark: %s, %s', (mode, text) => {
      expect(wrongIn(mode, text, (theme) => {
        const card = drawn(theme, icons);
        const inks = [...card.querySelectorAll('svg')].map((svg) => {
          const own = [svg, ...svg.querySelectorAll('*')].flatMap((el) => ['stroke', 'fill'].map((key) => el.getAttribute(key))).find((ink) => ink && ink !== 'none' && ink !== 'currentColor');
          return own ?? getComputedStyle(svg).color;
        });
        const run = [...along(stopsOf(card, theme, 'rest')), ...along(stopsOf(card, theme, 'pressed'))];
        expect(inks).toHaveLength(iconCount);
        return inks.flatMap((ink, i) => faults(`icon ${i}`, ink, run, markOf(text)));
      })).toEqual([]);
    });

    it.each(SETTINGS)('every see-through Button reads, its label as a word and its line as a mark, at rest and pressed: %s, %s', (mode, text) => {
      expect(wrongIn(mode, text, (theme) => {
        const card = drawn(theme, buttons(theme));
        const run = [...along(stopsOf(card, theme, 'rest')), ...along(stopsOf(card, theme, 'pressed'))];
        return STATES.flatMap((state) => {
          return SEE_THROUGH.flatMap((variant) =>
            BUTTON_COLORS.flatMap((color) => {
              const { ink, edge, wash } = buttonOf(card, `${variant}-${color}`, theme, state);
              const under = laidOn(run, wash);
              return [...faults(`${state} ${variant} ${color}`, ink, under, text), ...(edge === undefined ? [] : faults(`${state} ${variant} ${color} line`, edge, under, markOf(text)))];
            }),
          );
        });
      }, BRANDS.slice(0, 4))).toEqual([]);
    });

    const grounds: Record<string, React.ReactElement> = { ...papers, 'glass BaseListCard': ROW };
    it.each(Object.keys(grounds))('%s, never told about the Card, keeps the inks it has on the page', (part) => {
      for (const [mode, primary] of [['dark', '#d8337b'], ['light', '#1b2a4a']] as const) {
        const theme = createUiTheme({ mode, palette: { primary } });
        const inks = (card: HTMLElement): string[] => {
          const seen = wordsIn(card).map(({ text, ink }) => `${text}: ${ink}`);
          cleanup();
          return seen;
        };
        const inside = inks(drawn(theme, grounds[part]));
        expect(inside.length).toBeGreaterThan(0);
        expect(inside, `${mode}, ${primary}`).toEqual(inks(render(<div data-testid="page">{onPage(boxed, theme, grounds[part])}</div>).getByTestId('page')));
      }
    });

  });
}

/** Parts nobody told about the Card. A file of their own: in jsdom each style already written slows the next draw. */
export function untoldCases({ name, boxed, stopsOf }: DrawnCard): void {
  const drawn = drawIn(boxed);

  describe(`what nobody told about a gradient Card, ${name} (FUT-8193)`, () => {
    it.each(Object.keys({ ...UNTOLD, ...UNTOLD_OVERLAYS }))('%s draws in the Card exactly what it draws on the page, and so does what it holds', (part) => {
      for (const mode of ['dark', 'light'] as const) {
        const theme = createUiTheme({ mode, palette: { primary: '#d8337b' } });
        const element = UNTOLD[part] ?? UNTOLD_OVERLAYS[part];
        const read = (tree: React.ReactElement): string[] => {
          const { container, queryByTestId } = render(tree);
          const beside = [...document.body.children].filter((child) => child !== container);
          const over = beside.length > 0 ? beside : document.querySelectorAll('[role="tooltip"]');
          const seen = markup(part in UNTOLD ? (queryByTestId('gradient') ?? container).children : over);
          cleanup();
          return seen;
        };
        const inside = read(boxed(theme, element));
        expect(inside.length).toBeGreaterThan(0);
        expect(inside, mode).toEqual(read(onPage(boxed, theme, element)));
      }
    });

    it.each(Object.keys(ON_THE_CARD).flatMap((part) => ([['light', 4.5], ['dark', 7]] as const).map(([mode, text]) => [part, mode, text] as const)))('%s, which paints no ground, writes words that read on the Card: %s, %s', (part, mode, text) => {
      expect(wrongIn(mode, text, (theme) => {
        const card = drawn(theme, ON_THE_CARD[part]);
        // React Native draws no words outside a Text, so there a raw string has no ink.
        const all = wordsIn(card).filter(({ ink }) => name === 'web' || ink !== 'canvastext');
        expect(all.length).toBeGreaterThan(0);
        return all.flatMap((word) => faults(word.text, word.ink, along(stopsOf(card, theme, 'rest')), text));
      }, BRANDS.slice(0, 3))).toEqual([]);
    });
  });
}

/** What a part draws, class names (each a digest of its style, hover and focus with it) and own styles included; ids are counted anew at each draw. */
const markup = (parts: Iterable<Element>): string[] =>
  [...parts].flatMap((part) => part.outerHTML.replace(/url\(#[^)]*\)/g, 'url()').replace(/ (id|for|name|aria-[a-z]+)="[^"]*"/g, '').replace(/></g, '>\n<').split('\n'));

/** The same provider with no Card: the Card is the one child of the host's theme. */
const onPage = (boxed: Renderer['boxed'], theme: UiTheme, part: React.ReactNode): React.ReactElement => {
  const provider = boxed(theme, null) as React.ReactElement<{ children: React.ReactNode }>;
  return React.cloneElement(provider, {}, part);
};
