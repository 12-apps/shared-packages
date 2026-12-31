import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { FEW_SEEDS, READS_FOR_SURE } from '../../../../tokens/__tests__/any-seed';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor, isReadable } from '../../../../tokens/color';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { meterPaints, pillPaint } from '../../../form/PasswordStrength/PasswordStrength.look';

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

/** A selector's weight: its ids, then its classes, attributes and states, then its tags; `:not()` weighs what it names. */
const weightOf = (selector: string): number => {
  const named = selector.replaceAll(/:where\([^)]*\)/gu, '').replaceAll(/:(?:not|is)\(/gu, ' ');
  const count = (pattern: RegExp): number => named.match(pattern)?.length ?? 0;
  return count(/#[\w-]+/gu) * 1e6 + count(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/gu) * 1e3 + count(/(?<![\w.#:[-])[a-z][\w-]*/gu);
};

/** Whether `element` is one `selector` names: never for a selector jsdom cannot read. */
const isNamedBy = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/** The weight of the heaviest of `selectors` that names `element`. */
const matching = (element: Element, selectors: string): number =>
  Math.max(...selectors.split(/,(?![^(]*\))/u).map((selector) => (isNamedBy(element, selector) ? weightOf(selector) : -1)));

/** The colour the page states for `element` itself. jsdom lets the last rule win whatever its selector weighs, so the winner is read by hand. */
const statedInk = (element: Element): string => {
  let [won, heaviest] = [element instanceof HTMLElement ? element.style.color : '', 0];
  if (won) return won;
  for (const rule of [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules])) {
    if (!(rule instanceof CSSStyleRule) || !rule.style.color || rule.selectorText.includes('::')) continue;
    const weight = matching(element, rule.selectorText);
    if (weight >= heaviest) [won, heaviest] = [rule.style.color, weight];
  }
  return won;
};

/** The variable a `var()` names, as `element` states it. */
const named = (element: Element, color: string): string => {
  const [, name] = /^var\((--[\w-]+)\)$/u.exec(color) ?? [];
  return name === undefined ? color : getComputedStyle(element).getPropertyValue(name);
};

/** The ink `element` is written in: its own, or that of what it stands in. */
export const inkOf = (element: Element): string => {
  const color = named(element, statedInk(element));
  if (!['', 'inherit', 'currentcolor'].includes(color.toLowerCase())) return color;
  return element.parentElement ? inkOf(element.parentElement) : getComputedStyle(element).color;
};

/** Every word drawn inside `root`, a field's own value among them; the bubble over a slider's thumb is a ground of its own. */
export const wordsIn = (root: Element): Word[] =>
  [...root.querySelectorAll('*')]
    .filter((element) => element.tagName !== 'STYLE' && !element.closest('.MuiSlider-valueLabel') && ([...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) || element.tagName === 'TEXTAREA'))
    .map((element) => ({ text: element.textContent ?? '', ink: inkOf(element), ground: groundUnder(element) }));

const faultsIn = (words: readonly Word[], asked: number): string[] =>
  words.filter(({ ink, ground }) => exactSeen(ink, ground) * READS_FOR_SURE < asked).map(({ text, ink, ground }) => `"${text}": ${ink} on ${ground} reads ${exactSeen(ink, ground).toFixed(2)}`);

const inksOf = (words: readonly Word[]): string[] => words.map(({ text, ink }) => `${text}: ${ink}`);

/** The words `PasswordStrength` holds on its paper, which lets the fill through: its headings, its tips, and the one on its pill. */
const PILL_WORD = 'Muito fraca';
const isHeldWord = ({ text }: Word): boolean => [PILL_WORD, 'Força da senha', 'Requisitos:', 'Sugestões:'].includes(text) || text.startsWith('• ');

const BRANDS = [undefined, '#d8337b', '#e1276d', '#6465f1', ...FEW_SEEDS] as const;
const THEMES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 3.5].flatMap((brand) => BRANDS.map((primary) => [mode, brand, primary ?? 'default', primary] as const)));

/** The brand's fill, at either step of it, or the danger's. */
interface Fill {
  bg: 'primary' | 'danger';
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
  /** Papers a host paints itself, in `color`, each with a `Box bg="paper"` inside: a plain word (web), a `Text` and a quiet `Text`. */
  foreign: Readonly<Record<string, (color: string) => React.ReactElement>>;
}

/** A word inside a filled `Box` reads at the theme's number, and a part that paints its own paper in there keeps its own words (FUT-8028). */
export function fillWordsCases({ name, boxed, labels, words, papers, foreign }: Renderer): void {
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
        expect(inksOf(onFill.filter((word) => !isHeldWord(word))), `${mode}, ${primary}`).toEqual(inksOf(drawnFor(theme, papers[part]).filter((word) => !isHeldWord(word))));
      }
    });

    it.each(THEMES)('the held words of PasswordStrength read on its paper as painted, in the ink of the page where that one does: %s, %s, %s', (mode, brand, _, primary) => {
      const theme = createUiTheme({ mode, contrast: { brand }, ...(primary && { palette: { primary } }) });
      const heldWords = (fill?: Fill): Word[] => drawnFor(theme, papers.PasswordStrength, fill).filter(isHeldWord);
      const onPage = heldWords();
      for (const bg of ['primary', 'danger'] as const) {
        const paper = paintedOver(meterPaints(theme).flat(), [theme.palette[bg].main]);
        const pill = [...paper, ...paintedOver([pillPaint(theme, theme.palette.danger).wash], paper)];
        const onFill = heldWords({ bg });
        // The three headings, the pill, and at least one tip.
        expect(onFill.length).toBeGreaterThan(4);
        expect(onFill.map(({ text }) => text)).toEqual(onPage.map(({ text }) => text));
        onFill.forEach(({ text, ink }, at) => {
          const reads = (shade: string): number => Math.min(...(text === PILL_WORD ? pill : paper).map((ground) => exactSeen(shade, ground)));
          const pageInk = onPage[at]?.ink ?? '';
          expect(reads(ink), `${bg}, ${text}`).toBeGreaterThanOrEqual(4.5);
          if (reads(pageInk) >= 4.5) expect(ink, `${bg}, ${text}`).toBe(pageInk);
        });
      }
    });

    it.each(Object.keys(foreign).flatMap((part) => (['light', 'dark'] as const).map((mode) => [part, mode] as const)))('a Box bg="paper" inside %s of the host\'s gives its words the inks of the page: %s', (part, mode) => {
      const theme = createUiTheme({ mode });
      const paper = foreign[part]?.(theme.palette.background.paper);
      const onFill = drawnFor(theme, paper, { bg: 'danger' });
      // React Native draws no bare word in a `View`.
      expect(onFill.map(({ text }) => text)).toEqual([...(name === 'web' ? ['Plain'] : []), 'Said', 'Quiet']);
      expect(faultsIn(onFill, 4.5)).toEqual([]);
      // The page's body ink, which MUI's baseline gives the document.
      const onPage = drawnFor(theme, <div style={{ color: theme.palette.text.primary }}>{paper}</div>);
      expect(onFill.map(({ ink }) => decomposeColor(ink))).toEqual(onPage.map(({ ink }) => decomposeColor(ink)));
    });
  });
}
