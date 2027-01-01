import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { userEvent } from 'storybook/test';
import { describe, expect, it } from 'vitest';

import type { BoxBaseProps } from '../Box.base';
import type { RowButtonBaseProps } from '../../RowButton/RowButton.base';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

type Fill = Pick<BoxBaseProps, 'bg' | 'bgStep'>;
/** What a host picks a part with. */
type Look = Pick<RowButtonBaseProps, 'bg' | 'bgStep' | 'tint' | 'bordered' | 'borderColor' | 'outline'>;

interface Renderer {
  name: 'web' | 'native';
  /** `part` on the page under `theme`, or inside a `Box` on `fill`. */
  around: (theme: UiTheme, part: React.ReactElement, fill?: Fill) => React.ReactElement;
  /** The parts that take a Box's look, each with the test id `part` and a plain word with the test id `word`. */
  parts: Readonly<Record<string, (look: Look) => React.ReactElement>>;
  /** Of those, the ones that draw a ring of their own under the keyboard, and the look that names one. */
  focused: Readonly<Record<string, React.ReactElement>>;
  /** The ground a row takes under the pointer (web) or a finger (native). */
  pointedGround: () => string;
}

/** What lies under a picked part, named by the host through the part's own props. */
const PICKED: Readonly<Record<string, Look>> = {
  'no ground': {},
  'the selected wash': { bg: 'selected' },
  'a tint': { tint: { color: 'primary', alpha: 0.12 } },
  paper: { bg: 'paper' },
};
const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'text', 'text-secondary'] as const;
/** What a row can stand on besides those: a fill, whose words are its own. */
const ROW_GROUNDS: Readonly<Record<string, Look>> = { ...PICKED, 'a fill': { bg: 'primary' }, 'a solid fill': { bg: 'danger', bgStep: 'solid' } };
/** No ground, written as a colour a ratio is read through: `transparent` has none, and would pass any check. */
const NO_GROUND = 'rgba(0, 0, 0, 0)';
/** The default brand, one too light for a light page, and one too dark for a dark page. */
const BRANDS = ['#6366f1', '#ffd54f', '#1b2a4a'];
const FILLS: readonly (Fill | undefined)[] = [undefined, { bg: 'primary' }, { bg: 'danger', bgStep: 'solid' }];
const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];

const THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) => BRANDS.map((primary) => [`${mode}, ${primary}, at ${contrast.text}`, createUiTheme({ mode, contrast, palette: { primary } })] as const)),
);

/** A middle tone can leave no colour that makes the ratio: then it is the best there is. */
const reachable = (grounds: string[], min: number): number => Math.min(min, Math.max(...['#ffffff', '#000000'].map((ink) => worstRatio(ink, grounds, min))));

/**
 * The lines a host draws around what is picked and around what holds the keyboard: with the part's own props they read at the
 * theme's `nonText`, and the words inside at its `text`, so no host calculates either (FUT-8236).
 */
export function pickedLineCases({ name, around, parts, focused, pointedGround }: Renderer): void {
  const groundsOf = (theme: UiTheme, fill?: Fill): string[] => {
    const { background } = theme.palette;
    return fill === undefined ? [background.default, background.paper] : [getComputedStyle(screen.getByTestId('around')).backgroundColor];
  };

  describe.each(THEMES)(`the lines of a picked part, ${name}, %s`, (_name, theme) => {
    const { text, nonText } = theme.contrast as { text: number; nonText: number };
    /** The line to report of a pair that reads under what is asked; none when it reads. */
    const under = (ink: string, grounds: string[], min: number, what: string): string[] => {
      const [reads, asked] = [worstRatio(ink, grounds, min), reachable(grounds, min)];
      return reads >= asked ? [] : [`${what}: ${ink} on ${grounds.join(', ')} reads ${reads}, ${asked} asked`];
    };

    it.each(Object.keys(parts))('%s: its border and its ring', (part) => {
      const low: string[] = [];
      for (const fill of FILLS) {
        for (const [ground, look] of Object.entries(PICKED)) {
          for (const color of COLORS) {
            render(around(theme, (parts[part] as (look: Look) => React.ReactElement)({ ...look, bordered: true, borderColor: color, outline: { width: 2, color } }), fill));
            const page = groundsOf(theme, fill);
            const { borderTopColor, outlineColor, backgroundColor } = getComputedStyle(screen.getByTestId('part'));
            const inside = paintedOver([backgroundColor || NO_GROUND], page);
            const what = `${color} on ${ground}, ${fill?.bg ?? 'page'}`;
            low.push(...under(borderTopColor, [...page, ...inside], nonText, `border ${what}`));
            low.push(...under(outlineColor, page, nonText, `ring ${what}`));
            if (color === 'primary') low.push(...under(getComputedStyle(screen.getByTestId('word')).color, inside, text, `word ${what}`));
            cleanup();
          }
        }
      }
      expect(low.join('\n')).toBe('');
    });

    it('RowButton: its words, at rest and under the pointer', () => {
      const unread: string[] = [];
      for (const fill of FILLS) {
        for (const [ground, look] of Object.entries(ROW_GROUNDS)) {
          render(around(theme, (parts.RowButton as (look: Look) => React.ReactElement)(look), fill));
          const page = groundsOf(theme, fill);
          const what = `on ${ground}, ${fill?.bg ?? 'page'}`;
          const word = getComputedStyle(screen.getByTestId('word')).color;
          unread.push(...under(word, paintedOver([getComputedStyle(screen.getByTestId('part')).backgroundColor || NO_GROUND], page), text, `at rest ${what}`));
          unread.push(...under(word, paintedOver([pointedGround()], page), text, `pointed ${what}`));
          cleanup();
        }
      }
      expect(unread.join('\n')).toBe('');
    });

    if (Object.keys(focused).length > 0) {
      it.each(Object.keys(focused))('%s: the ring of the keyboard', async (part) => {
        const low: string[] = [];
        for (const fill of FILLS) {
          render(around(theme, focused[part] as React.ReactElement, fill));
          await userEvent.tab();
          // The engine keeps the shorthand of a rule whole: the colour is what follows its style.
          const { outline, outlineColor } = getComputedStyle(screen.getByTestId('part'));
          const ring = outlineColor || (outline.split('solid ')[1] ?? 'no ring');
          low.push(...under(ring, groundsOf(theme, fill), nonText, `${fill?.bg ?? 'page'}`));
          cleanup();
        }
        expect(low.join('\n')).toBe('');
      });
    }
  });
}
