import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import type { WordsAround } from '../words-around';
import type { BoxBaseProps } from '../../components/layout/Box/Box.base';
import { blend, decomposeColor } from '../../tokens/color';
import { exactSeen } from '../../tokens/__tests__/measure';

type Drawn = React.ComponentType<BoxBaseProps & { children?: React.ReactNode; dataTestId?: string }>;
type Word = React.ComponentType<WordsAround & { children?: React.ReactNode; dataTestId?: string }>;
export type Mode = 'light' | 'dark';

/** A renderer's own `Box` and `Text`, and its default theme in a mode. */
export interface Renderer {
  Box: Drawn;
  Text: Word;
  themed: (mode: Mode) => { page: string; wrap: (children: React.ReactNode) => React.ReactElement };
}

const COLORS = ['neutral', 'primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const;
const INKS = ['main', 'onTint', 'light', 'dark', 'inverse', 'inverseDefault', 'onFill', 'onPage', 'onWash', 'onSolid'] as const;

/** Every ground a `Box` paints. */
export const GROUNDS: Record<string, BoxBaseProps> = {
  ...Object.fromEntries((['default', 'paper', 'raised', 'sunken', 'transparent', 'selected', 'hover', 'inverse', 'inverse-opaque', 'white', 'always-light', 'soft-success', 'soft-warning', 'soft-danger', 'soft-info'] as const).map((bg) => [bg, { bg }])),
  ...Object.fromEntries(COLORS.map((bg) => [bg, { bg }])),
  ...Object.fromEntries(COLORS.map((bg) => [`${bg} solid`, { bg, bgStep: 'solid' as const }])),
  ...Object.fromEntries([...COLORS, 'text' as const, 'text-secondary' as const].map((color) => [`tint ${color}`, { tint: { color, alpha: 0.18 } }])),
};

const PLAIN = new Set(['default', 'paper', 'raised', 'sunken', 'transparent']);
/** The pairs `Box.md` promises to read, in "Which ink on which ground". */
const reads = (mode: Mode, ground: string, color: string, ink: string): boolean => {
  if (ink === 'main') return color === 'neutral' || PLAIN.has(ground);
  if (ink === 'onFill') return /^(white|always-light|inverse|neutral|primary|secondary|success|warning|danger|info)\b/.test(ground);
  if (ink !== 'onTint') return false;
  if (ground === 'selected') return !(mode === 'dark' && color === 'danger');
  return ground === 'hover' || ground.startsWith('soft-') || ground === `tint ${color}`;
};

const paintOf = (at: Element): string => getComputedStyle(at).backgroundColor;
/** What is seen under an element: each see-through ground laid over the one behind it, down to the page. */
const seenUnder = (from: Element, page: string): string => {
  const layers: string[] = [];
  for (let at: Element | null = from; at; at = at.parentElement) layers.push(paintOf(at));
  return layers.filter((paint) => paint !== '' && paint !== 'transparent').reduceRight((under, paint) => blend(under, paint, decomposeColor(paint).values[3] ?? 1), page);
};

export function contrastCases({ Box, Text, themed }: Renderer): void {
  describe.each(['light', 'dark'] as const)('the words of a Box on each ground it paints (%s)', (mode) => {
    const { page, wrap } = themed(mode);
    it.each(Object.entries(GROUNDS))('%s', (name, ground) => {
      const pairs = COLORS.flatMap((color) => INKS.map((ink) => ({ color, ink })));
      render(wrap(
        <Box {...ground} dataTestId="ground">
          {pairs.map((text) => (
            <React.Fragment key={`${text.color} ${text.ink}`}>
              <Text {...text} dataTestId={`own ${text.color} ${text.ink}`}>Ana</Text>
              <Box text={text}><Text dataTestId={`said ${text.color} ${text.ink}`}>Ana</Text></Box>
            </React.Fragment>
          ))}
        </Box>,
      ));
      const under = seenUnder(screen.getByTestId('ground'), page);
      for (const { color, ink } of pairs) {
        const inkAt = (who: string): string => getComputedStyle(screen.getByTestId(`${who} ${color} ${ink}`)).color;
        expect([color, ink, inkAt('said')]).toEqual([color, ink, inkAt('own')]);
        if (reads(mode, name, color, ink)) expect(exactSeen(inkAt('said'), under), `${color} ${ink}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
}
