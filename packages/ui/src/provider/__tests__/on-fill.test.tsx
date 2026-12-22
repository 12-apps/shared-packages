/**
 * WHAT SITS ON A BRAND FILL READS ON IT, ON THE WEB (FUT-8028).
 *
 * A `Text` that states no colour wrote the page's black on a gradient Card,
 * the palette's greys sat on Command's gradient, and a Tabs count let the
 * selected pill's fill through under an ink chosen for the page.
 */
import { getOverlayAlpha } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Command } from '../../components/form/Command/Command';
import { commandInkTheme } from '../../components/form/Command/Command.styles';
import { Box } from '../../components/layout/Box/Box';
import { Card, CardHeader } from '../../components/layout/Card/Card';
import { Tabs } from '../../components/navigation/Tabs/Tabs';
import { Text } from '../../components/typography/Text/Text';
import { createTheme, ThemeProvider, type Theme } from '../../mui/styles';
import { exactSeen } from '../../tokens/__tests__/measure';
import { blend } from '../../tokens/color';
import { inkOn, pageGrounds, paintedOver } from '../../tokens/hold-contrast';
import { themeHoverFill } from '../../tokens/scales';
import { createUiTheme } from '../../tokens/theme';
import { muiThemeOptionsFrom } from '../mui-bridge';

afterEach(cleanup);

const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0'];
const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ mode, text, primary }))),
);
const themeOf = ({ mode, text, primary }: (typeof CASES)[number]): Theme =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary === undefined ? {} : { primary } })));
/** jsdom says `inherit` where a browser resolves it. */
const inkOf = (id: string): string => {
  let node: Element | null = screen.getByTestId(id);
  while (node && getComputedStyle(node).color === 'inherit') node = node.parentElement;
  return node ? getComputedStyle(node).color : '';
};
/** What this ground allows: `text`, or the better of black and white where neither reaches it. */
const within = (text: number, ground: string): number =>
  Math.min(text, Math.max(exactSeen('#fff', ground), exactSeen('#000', ground)) - 0.01);

describe.each(CASES)('$mode, declared $text, $primary', (one) => {
  const theme = themeOf(one);
  const { text } = one;
  const { background, primary } = theme.palette;
  const show = (node: React.ReactNode): void => {
    render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);
  };

  it('a Text on a gradient Card writes the ink of the fill', () => {
    show(<Card variant="gradient"><Text dataTestId="word">Vai</Text><Box bg="hover"><Text dataTestId="washed">Vai</Text></Box></Card>);
    for (const id of ['word', 'washed']) {
      expect(exactSeen(inkOf(id), primary.main), id).toBeGreaterThanOrEqual(text);
      expect(exactSeen(inkOf(id), themeHoverFill(theme, primary)), id).toBeGreaterThanOrEqual(text);
    }
  });

  it('the subtitle of a gradient Card writes the ink of the fill, and stays muted on paper', () => {
    show(
      <Card variant="gradient">
        <CardHeader title="Total" subtitle={<span data-testid="on-fill">Hoje</span>} />
        <Card><CardHeader title="Total" subtitle={<span data-testid="on-paper">Hoje</span>} /></Card>
      </Card>,
    );
    expect(exactSeen(inkOf('on-fill'), primary.main)).toBeGreaterThanOrEqual(text);
    expect(inkOf('on-paper')).not.toBe(inkOf('on-fill'));
  });

  it('a Text on its own ground inside that Card, or with its own colour, keeps it', () => {
    show(
      <Card variant="gradient">
        <Text dataTestId="stated" color="neutral">Vai</Text>
        <Box bg="paper"><Text dataTestId="boxed">Vai</Text></Box>
        <Card><Text dataTestId="nested">Vai</Text></Card>
      </Card>,
    );
    for (const id of ['boxed', 'nested']) expect(inkOf(id), id).toBe(inkOf('stated'));
    expect(exactSeen(inkOf('boxed'), background.paper)).toBeGreaterThanOrEqual(text);
  });

  it('a count on a selected pill holds its ink on the ground it paints', () => {
    show(
      <Tabs
        variant="pills"
        value="a"
        onChange={() => undefined}
        closeTabLabel="Fechar"
        items={(['neutral', 'warning'] as const).map((tone) => ({ id: tone, label: tone, count: { value: 2, tone }, content: null }))}
      />,
    );
    for (const pill of document.querySelectorAll('[data-tone]')) {
      const { backgroundColor, color } = getComputedStyle(pill);
      // Opaque, so neither the fill nor its hover shows through.
      for (const under of [primary.main, themeHoverFill(theme, primary), background.paper]) {
        expect(exactSeen(color, inkOn(backgroundColor, under))).toBeGreaterThanOrEqual(text);
      }
      expect(backgroundColor).toMatch(/^rgb\(|^#/);
    }
  });

  it.each(['primary', 'success'] as const)('the words of a gradient Command read on both its stops, %s', (color) => {
    const { palette } = commandInkTheme(theme, 'gradient', color);
    const fill = theme.palette[color];
    for (const ink of [palette.text.primary, palette.text.secondary, palette.action.active]) {
      for (const stop of [fill.main, themeHoverFill(theme, fill)]) expect(exactSeen(ink, stop)).toBeGreaterThanOrEqual(within(text, fill.main));
    }
  });

  it('the words of a glass Command read over the scrim, selected or not', () => {
    const { palette } = commandInkTheme(theme, 'glass', 'primary');
    for (const page of paintedOver([background.paper], pageGrounds(theme)).concat(background.default)) {
      const flat = blend(blend(page, '#000', 0.5), background.paper, 0.1);
      // A dark dialog's paper lies under MUI's white elevation overlay.
      const glass = theme.palette.mode === 'dark' ? blend(flat, '#fff', Number(getOverlayAlpha(24))) : flat;
      for (const ground of [glass, blend(glass, primary.main, 0.16)]) {
        for (const ink of [palette.text.primary, palette.text.secondary, palette.action.active]) {
          expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(within(text, ground));
        }
      }
    }
  });
});

it('a Command writes its rows in that ink, and leaves its host the outer theme', () => {
  const theme = themeOf({ mode: 'light', text: 4.5, primary: undefined });
  const item = { id: 'a', label: 'Novo pedido', description: 'Abre a mesa', shortcut: 'N' };
  render(
    <ThemeProvider theme={theme}>
      <Command open variant="gradient" showDescriptions showShortcuts items={[item]}><Text dataTestId="host">Vai</Text></Command>
    </ThemeProvider>,
  );
  for (const word of ['Abre a mesa', 'N']) {
    expect(exactSeen(getComputedStyle(screen.getByText(word)).color, theme.palette.primary.main), word).toBeGreaterThanOrEqual(4.5);
  }
  expect(exactSeen(inkOf('host'), theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
});
