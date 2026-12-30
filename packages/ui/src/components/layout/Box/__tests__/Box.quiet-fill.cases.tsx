import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { wordsIn } from './Box.fill-words.cases';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

/** Invented brands, from a pale one to a dark one, the mid tones on which neither end reads far from the number among them. */
const BRANDS = ['#d8337b', '#e1276d', '#6465f1', '#1b2a4a', '#f0c94a', '#7a7a7a', '#0f8a6d'] as const;
const FILLS = (['light', 'dark'] as const).flatMap((mode) => BRANDS.flatMap((primary) => (['main', 'solid'] as const).map((bgStep) => [mode, primary, bgStep] as const)));

interface Quiet {
  part: React.ReactElement;
  /** The quiet words of the part, which are the ones judged. */
  says: readonly string[];
}

interface Renderer {
  name: 'web' | 'native';
  /** `children` inside a `Box` of the brand's own fill with the test id `box`, under `theme`. */
  boxed: (theme: UiTheme, children: React.ReactNode, bgStep: 'main' | 'solid') => React.ReactElement;
  quiet: Readonly<Record<string, Quiet>>;
}

/** The share of itself an element is drawn at, with all it stands in up to the box. */
const shareOf = (element: Element | null, share = 1): number => (element ? shareOf(element.parentElement, share * Number(getComputedStyle(element).opacity || 1)) : share);

/** A quiet word on a brand's exact fill reads at the theme's number for text, by itself and under the see-through wash of its part (FUT-8028). */
export function quietFillCases({ name, boxed, quiet }: Renderer): void {
  describe(`a quiet word on the exact fill of a brand, ${name} (FUT-8028)`, () => {
    it.each(Object.keys(quiet))('%s reads at the number the theme declares for text', (one) => {
      const { part, says } = quiet[one] as Quiet;
      const under: string[] = [];
      for (const [mode, primary, bgStep] of FILLS) {
        const theme = createUiTheme({ mode, palette: { primary } });
        const { text: asked } = resolveContrast(theme.contrast);
        render(boxed(theme, part, bgStep));
        const words = wordsIn(screen.getByTestId('box')).filter(({ text }) => says.includes(text));
        expect(words.map(({ text }) => text)).toEqual(says);
        for (const { text, ink, ground } of words) {
          const reads = exactSeen(ink, ground);
          if (reads < asked) under.push(`${mode} ${primary} ${bgStep}, "${text}": ${ink} on ${ground} reads ${reads.toFixed(2)}`);
          if (shareOf(screen.getByText(text)) < 1) under.push(`${mode} ${primary} ${bgStep}, "${text}" is drawn faded`);
        }
        cleanup();
      }
      expect(under).toEqual([]);
    });
  });
}
