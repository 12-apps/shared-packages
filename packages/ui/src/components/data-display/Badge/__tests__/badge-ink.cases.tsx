/**
 * A drawn Badge reads at the contrast the theme declares, on its own and on what it hangs over (FUT-8232). One list for
 * the web and for native: each shell hands in its own Badge, Chip, Box and provider.
 */
import { render, screen } from '@testing-library/react';
import type { ComponentType, ReactElement, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import type { BadgeVariant } from '../Badge.base';
import { badgeColours } from '../Badge.paint';
import { COLOURS, lowest, SETTINGS, themeAt } from '../../Chip/__tests__/chip-outlined-ink.cases';
import { isTranslucent } from '../../../../tokens/hold-contrast';
// `.js`, spelled out: under the native lane `./brand-palette` finds its `.native` file, which names itself and comes back empty.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

type Colour = (typeof COLOURS)[number];

export interface BadgeRenderer {
  Badge: ComponentType<{ variant?: BadgeVariant; color?: Colour; badgeContent?: ReactNode; max?: number; showZero?: boolean; dataTestId?: string; children?: ReactNode }>;
  Chip: ComponentType<{ label: string; color?: Colour }>;
  Avatar: ComponentType<{ fallback?: string; color?: Colour }>;
  Button: ComponentType<{ color?: Colour; children?: ReactNode }>;
  Box: ComponentType<{ bg?: 'primary' | 'danger'; children?: ReactNode }>;
  wrap: (theme: UiTheme, children: ReactNode) => ReactElement;
  /** The colour the words of the badge under test id `id` are written in. */
  words: (id: string) => string;
  /** The ground of that badge (each end of it, where it runs from one shade to another) and the line round it. */
  chip: (id: string) => { grounds: string[]; line: string };
}

const WORDED: readonly BadgeVariant[] = ['default', 'count', 'gradient', 'glass', 'outline', 'secondary', 'destructive', 'success', 'warning'];

/** `asked`, or what the better of pure white and black gives there: no ink reads higher. */
const reachable = (asked: number, grounds: readonly string[]): number => Math.min(asked, Math.max(lowest('#ffffff', grounds), lowest('#000000', grounds)));

export function badgeInkCases({ Badge, Chip, Avatar, Button, Box, wrap, words, chip }: BadgeRenderer): void {
  describe.each(SETTINGS)('a drawn Badge, %s, words at %s and line at %s', (mode, text) => {
    const theme = themeAt(mode, [text, text === 7 ? 4.5 : 3]);
    const read = (id: string): { ink: string; grounds: string[] } => ({ ink: words(id), grounds: chip(id).grounds });

    it.each(WORDED)('%s writes its words at the number in every colour, on the page and inside a filled Box', (variant) => {
      render(
        wrap(
          theme,
          <>
            {COLOURS.map((color) => (
              <Badge key={color} variant={variant} color={color} badgeContent="7" dataTestId={`page-${color}`} />
            ))}
            <Box bg="primary">
              {COLOURS.map((color) => (
                <Badge key={color} variant={variant} color={color} badgeContent="7" dataTestId={`box-${color}`} />
              ))}
            </Box>
          </>,
        ),
      );
      for (const place of ['page', 'box']) {
        for (const color of COLOURS) {
          const { ink, grounds } = read(`${place}-${color}`);
          expect(grounds.some(isTranslucent), `${place} ${color}: ${grounds.join()}`).toBe(false);
          expect(lowest(ink, grounds), `${place} ${color}: ${ink} on ${grounds.join()}`).toBeGreaterThanOrEqual(reachable(text, grounds));
        }
      }
    });

    it('reads the same hung over a Chip, an Avatar, a Button and a filled Box as on its own', () => {
      render(
        wrap(
          theme,
          <>
            <Badge variant="secondary" color="danger" badgeContent="3" dataTestId="alone" />
            <Badge variant="secondary" color="danger" badgeContent="3" dataTestId="on-chip">
              <Chip label="Filter" color="primary" />
            </Badge>
            <Badge variant="secondary" color="danger" badgeContent="3" dataTestId="on-avatar">
              <Avatar fallback="AB" color="primary" />
            </Badge>
            <Badge variant="secondary" color="danger" badgeContent="3" dataTestId="on-button">
              <Button color="primary">Save</Button>
            </Badge>
            <Badge variant="secondary" color="danger" badgeContent="3" dataTestId="on-box">
              <Box bg="primary">x</Box>
            </Badge>
          </>,
        ),
      );
      const alone = read('alone');
      expect(alone.grounds.some(isTranslucent)).toBe(false);
      expect(read('on-chip')).toEqual(alone);
      expect(read('on-avatar')).toEqual(alone);
      expect(read('on-button')).toEqual(alone);
      expect(read('on-box')).toEqual(alone);
      expect(lowest(alone.ink, alone.grounds)).toBeGreaterThanOrEqual(reachable(text, alone.grounds));
    });

    it('takes the fill of the Box it is in for an outline badge, and marks its line on that fill', () => {
      render(
        wrap(
          theme,
          <Box bg="primary">
            <Badge variant="outline" color="primary" badgeContent="9" dataTestId="in" />
          </Box>,
        ),
      );
      const { grounds, line } = chip('in');
      expect(lowest(theme.palette.primary.main, grounds)).toBeCloseTo(1, 2);
      expect(lowest(words('in'), grounds)).toBeGreaterThanOrEqual(reachable(text, grounds));
      expect(lowest(line, grounds)).toBeGreaterThanOrEqual(reachable(text === 7 ? 4.5 : 3, grounds));
    });

    it.each(['default', 'gradient', 'dot', 'count'] as const)('%s keeps a ring that reads on the filled Box it is in no lower than the card does', (variant) => {
      const solved = createUiTheme({ brandPalette: solveBrandPalette({ mode, primary: mode === 'light' ? '#ffb300' : '#1b5e20', contrast: { text, nonText: text === 7 ? 4.5 : 3 } }) });
      const { paper } = solved.palette.background;
      render(
        wrap(
          solved,
          (['primary', 'danger'] as const).map((bg) => (
            <Box key={bg} bg={bg}>
              {COLOURS.map((color) => (
                <Badge key={color} variant={variant} color={color} badgeContent="7" dataTestId={`${bg}-${color}`} />
              ))}
            </Box>
          )),
        ),
      );
      for (const bg of ['primary', 'danger'] as const) {
        const fill = [solved.palette[bg].main];
        for (const color of COLOURS) expect(lowest(chip(`${bg}-${color}`).line, fill), `${color} in a ${bg} Box`).toBeGreaterThanOrEqual(lowest(paper, fill));
      }
      // The theme states an outline for its page, so the ring above was chosen and not the only one there.
      expect(COLOURS.some((color) => badgeColours(solved, variant, color, solved.palette.neutral).line)).toBe(true);
    });

    it('writes a count past its max, and a zero that is shown, in the same ink as any other', () => {
      render(
        wrap(
          theme,
          <>
            <Badge variant="count" color="danger" badgeContent={5} dataTestId="few" />
            <Badge variant="count" color="danger" badgeContent={250} max={99} dataTestId="many" />
            <Badge variant="count" color="danger" badgeContent={0} showZero dataTestId="zero" />
          </>,
        ),
      );
      expect(screen.getByTestId('many-content').textContent).toBe('99+');
      expect(screen.getByTestId('zero-content').textContent).toBe('0');
      expect(read('many')).toEqual(read('few'));
      expect(read('zero')).toEqual(read('few'));
      expect(lowest(words('many'), chip('many').grounds)).toBeGreaterThanOrEqual(reachable(text, chip('many').grounds));
    });

    it('fills a dot with its role and writes nothing on it', () => {
      render(wrap(theme, <Badge variant="dot" color="success" dataTestId="dot" />));
      expect(lowest(theme.palette.success.main, chip('dot').grounds)).toBeCloseTo(1, 2);
      expect(screen.queryAllByTestId('dot-content')).toHaveLength(0);
    });
  });
}
