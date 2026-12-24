import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { alpha, createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { PT_BR_DATA_VIEWS_COPY } from '../../../../pt-BR.data-display';
import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { cardGradient } from '../../../layout/Card/Card.gradient';
import { Text } from '../../../typography/Text/Text';
import { BaseCard } from '../base-card';
import { BaseListCard } from '../base-list-card';
import { DataViewsCopyProvider } from '../data-views-copy-context';

/** A selected, quiet or hovered row paints a wash and no paper, so what it holds is calculated on what shows through (FUT-8028). */
describe.each((['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ mode, text }))))('what a row or tile holds on a coloured surface, $mode at $text', ({ mode, text }) => {
  afterEach(cleanup);
  const ui = createUiTheme({ mode, contrast: { text } });
  const page = createTheme(muiThemeOptionsFrom(ui));
  const { rest, hover } = cardGradient(ui, [ui.palette.primary, ui.palette.secondary], false);
  const show = (part: React.ReactNode): void => {
    render(<ThemeProvider theme={page}><DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{part}</DataViewsCopyProvider></ThemeProvider>);
  };
  const word = <Text color="danger" dataTestId="word">a</Text>;
  const ink = (): string => getComputedStyle(screen.getByTestId('word')).color;
  const surfaces = {
    'a Box filled with primary': {
      on: (part: React.ReactNode) => <Box bg="primary" dataTestId="surface">{part}</Box>,
      grounds: () => [getComputedStyle(screen.getByTestId('surface')).backgroundColor],
    },
    'a gradient Card': { on: (part: React.ReactNode) => <Card variant="gradient">{part}</Card>, grounds: () => [...rest, ...hover] },
  };
  const { selected, hover: hovered } = page.palette.action;
  /** What a glass row paints at rest; under the pointer the wash takes its place. */
  const pane = alpha(page.palette.background.paper, 0.55);
  const row = <BaseListCard testId="row" title="a" onClick={() => undefined}>{word}</BaseListCard>;
  const WASHED: Record<string, { part: React.ReactNode; wash: string }> = {
    'a selected row': { part: <BaseListCard testId="row" title="a" selectable selected onToggleSelect={() => undefined}>{word}</BaseListCard>, wash: selected },
    'a selected tile': { part: <BaseCard testId="row" title="a" selectable selected onToggleSelect={() => undefined}>{word}</BaseCard>, wash: selected },
    'a quiet tile': { part: <BaseCard testId="row" title="a" variant="ghost">{word}</BaseCard>, wash: hovered },
    'a quiet glass row': { part: <BaseListCard testId="row" title="a" variant="glass">{word}</BaseListCard>, wash: pane },
    'a glass row that acts, at rest': { part: <BaseListCard testId="row" title="a" variant="glass" onClick={() => undefined}>{word}</BaseListCard>, wash: pane },
    'a glass tile that acts, at rest': { part: <BaseCard testId="row" title="a" variant="glass" onClick={() => undefined}>{word}</BaseCard>, wash: pane },
    'a text tile': { part: <BaseCard testId="row" title="a" variant="text">{word}</BaseCard>, wash: 'rgba(0, 0, 0, 0)' },
  };
  /** The word reads at the theme's number, or as well as the better of white and black does there. At 7 a role keeps what the theme typed for it, so only the stock number is asked. */
  const reads = (grounds: readonly string[], wash: string): void => {
    const under = grounds.map((ground) => inkOn(wash, ground));
    const asked = Math.min(ui.contrast.text, 4.5);
    const of = (color: string): number => worstRatio(color, under, asked);
    expect(of(ink()), `${ink()} on ${under.join()}`).toBeGreaterThanOrEqual(Math.min(asked, Math.max(of('#fff'), of('#000'))) - 0.02);
  };

  describe.each(Object.entries(surfaces))('on %s', (_name, { on, grounds }) => {
    it.each(Object.entries(WASHED))('%s', (_part, { part, wash }) => {
      show(on(part));
      reads(grounds(), wash);
    });

    it.each([['row', BaseListCard], ['tile', BaseCard]] as const)('a glass %s that acts holds at rest what a quiet one does', (_kind, Part) => {
      const inks = (onClick?: () => void): string[] => {
        cleanup();
        show(on(<Part testId="row" title={<Text dataTestId="title">b</Text>} variant="glass" onClick={onClick}><Text dataTestId="plain">c</Text>{word}</Part>));
        return ['title', 'plain', 'word'].map((id) => getComputedStyle(screen.getByTestId(id)).color);
      };
      expect(inks(() => undefined)).toEqual(inks());
    });

    it('a glass row under the pointer: the wash on the surface, and the pane again after it', () => {
      show(on(<BaseListCard testId="row" title="a" variant="glass" onClick={() => undefined}>{word}</BaseListCard>));
      const atRest = ink();
      fireEvent.mouseEnter(screen.getByTestId('row'));
      reads(grounds(), hovered);
      fireEvent.mouseLeave(screen.getByTestId('row'));
      expect(ink()).toBe(atRest);
    });

    it('a row on its paper: the page\'s, and the surface\'s only while the pointer takes the paper off', () => {
      show(row);
      const onPage = ink();
      cleanup();
      show(on(row));
      expect(ink()).toBe(onPage);
      fireEvent.mouseEnter(screen.getByTestId('row'));
      reads(grounds(), hovered);
      fireEvent.mouseLeave(screen.getByTestId('row'));
      expect(ink()).toBe(onPage);
    });
  });
});
