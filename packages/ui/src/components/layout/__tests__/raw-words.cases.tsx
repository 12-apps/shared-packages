import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import type { BoxBaseProps } from '../Box/Box.base';
import { wordsIn, type Word } from '../Box/__tests__/Box.fill-words.cases';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { resolveContrast } from '../../../tokens/contrast.core';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/**
 * THE WORDS A PART WRITES STRAIGHT ON WHAT LIES AROUND IT ARE READ THERE (FUT-8236).
 *
 * A filled `Box` hands every ink down as the theme typed it, so a `Stepper`, a ledger, an empty list and a dashboard's title,
 * which paint nothing under their words, have to ask for the ink that reads on that fill.
 */

const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];
const THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) => [
    [`stock ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast })] as const,
    [`solved ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast, brandPalette: solveBrandPalette({ mode, primary: '#C2410C', secondary: '#0E7490', contrast }) })] as const,
    [`typed ${mode} at ${contrast.text}`, createUiTheme({ mode, contrast, palette: { primary: mode === 'light' ? '#ffd54f' : '#1b2a4a', info: '#c0392b' } })] as const,
  ]),
);

const FILLS = (['primary', 'secondary', 'danger', 'warning', 'success', 'info'] as const).flatMap((bg) => (['main', 'solid'] as const).map((bgStep) => ({ bg, bgStep })));

const PLACES: Readonly<Record<string, Partial<BoxBaseProps>>> = {
  'the page': {},
  'a panel': { bg: 'paper' },
  'a tint': { tint: { color: 'primary', alpha: 0.12 } },
  ...Object.fromEntries(FILLS.map((fill) => [`a ${fill.bgStep} ${fill.bg} Box`, fill])),
};

const STEPS = [
  { id: 'done', label: 'Cart' },
  { id: 'now', label: 'Address', description: 'Where to' },
  { id: 'next', label: 'Payment', description: 'How', optional: true },
  { id: 'off', label: 'Receipt', disabled: true },
];
type Name = 'Box' | 'Stepper' | 'Ledger' | 'TagList' | 'Dashboard' | 'DashboardHeader' | 'Drawer';
export type Kit = Record<Name, React.ElementType>;

/** The value of `Points` holds an element, so its words are runs of their own. */
const linesOf = (kit: Kit): object[] => [
  { label: 'Subtotal', value: 'R$ 50,00' },
  { label: 'Credit', value: '- R$ 4,20', tone: 'info' },
  { label: 'Points', value: ['twelve', <kit.Box key="end" />], tone: 'info' },
];

const partsOf = (kit: Kit): Readonly<Record<string, React.ReactElement>> => ({
  'a Stepper': <kit.Stepper steps={STEPS} activeStep="now" completed={new Set(['done'])} />,
  'a dense vertical Stepper': <kit.Stepper steps={STEPS} activeStep="next" completed={new Set(['done', 'now'])} orientation="vertical" size="sm" dense />,
  'a Ledger': <kit.Ledger lines={linesOf(kit)} total={{ label: 'Total', value: 'R$ 45,80' }} />,
  'an empty TagList': <kit.TagList items={[]} empty="No roles yet" />,
  'the title of a Dashboard': <kit.Dashboard><kit.DashboardHeader title="Devices" /></kit.Dashboard>,
});

/** The digit of a step is written on its circle, which has an ink of its own. */
const isDigit = ({ text }: Word): boolean => /^\d$/u.test(text);

/** What a word on `ground` is asked for: the number there, or the best black or white makes. */
const askedOn = (theme: UiTheme, ground: string, isBrand: boolean): number =>
  Math.min(resolveContrast(theme.contrast)[isBrand ? 'brand' : 'text'], ...[Math.max(exactSeen('#ffffff', ground), exactSeen('#000000', ground))]);

/** Every part in every place; `themed` puts a theme around what it draws. */
export function rawWordsCases(renderer: string, kit: Kit, box: (around: Partial<BoxBaseProps>, children: React.ReactNode) => React.ReactElement, themed: (theme: UiTheme, children: React.ReactElement) => React.ReactElement): void {
  const parts = partsOf(kit);
  /** The page writes in the body ink, as the baseline of a host makes it. */
  const draw = (theme: UiTheme, drawn: React.ReactElement): void => {
    const { text, background } = theme.palette;
    render(themed(theme, <><style>{`body { color: ${text.primary}; background-color: ${background.default}; }`}</style>{drawn}</>));
  };

  const faultsIn = (root: Element, theme: UiTheme, where: string, isBrand = false): string[] => {
    const words = wordsIn(root).filter((word) => !isDigit(word));
    expect(words.length, where).toBeGreaterThan(0);
    return words
      .filter(({ ink, ground }) => exactSeen(ink, ground) < askedOn(theme, ground, isBrand) - 0.01)
      .map(({ text, ink, ground }) => `${where}, "${text}": ${ink} on ${ground} reads ${exactSeen(ink, ground).toFixed(2)}`);
  };

  describe(`the words a part writes on what lies around it, ${renderer}`, () => {
    it.each(THEMES.flatMap(([name, theme]) => Object.keys(parts).map((part) => [part, name, theme] as const)))('%s reads on the page, a panel, a tint and every filled Box, %s', (part, _, theme) => {
      const faults: string[] = [];
      for (const [where, around] of Object.entries(PLACES)) {
        draw(theme, box(around, parts[part]));
        faults.push(...faultsIn(screen.getByTestId('around'), theme, where, around.bg === 'primary' || around.bg === 'secondary'));
        cleanup();
      }
      expect(faults.join('\n')).toBe('');
    });

    it.each(THEMES)('each reads in a Drawer, opened from a filled Box too, %s', async (_, theme) => {
      const faults: string[] = [];
      for (const [where, around] of [['the page', {}], ['a danger Box', { bg: 'danger', bgStep: 'solid' }]] as const) {
        for (const [part, element] of Object.entries(parts)) {
          draw(theme, box(around, <kit.Drawer open onClose={() => undefined}>{element}</kit.Drawer>));
          await act(async () => undefined);
          faults.push(...faultsIn(document.body, theme, `${part} from ${where}`));
          cleanup();
        }
      }
      expect(faults.join('\n')).toBe('');
    });
  });
}
