/**
 * A tab's inline count: said after the label, inside the tab — part of its
 * accessible name, so "Itens 2" reads as one control — and toned by what it
 * asks for.
 */
import { alpha, createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { UiProvider } from '../../../provider/UiProvider';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';
import { declaredPair, tintOf, tintStep } from '../../../tokens/declared-role';
import { COUNT_PILL, PILL_TAB } from './Tabs.metrics';
import { Tabs } from './Tabs';

afterEach(cleanup);

function renderTabs(): void {
  render(
    <Tabs
      closeTabLabel="Fechar"
      value="items"
      onChange={() => undefined}
      variant="underline"
      items={[
        { id: 'items', label: 'Itens', count: { value: 2 }, content: <p>itens</p> },
        { id: 'payment', label: 'Pagamento', count: { value: '!', tone: 'warning' }, content: <p>pagamento</p> },
        { id: 'chat', label: 'Conversa', count: { value: '1 nova', tone: 'danger' }, content: <p>conversa</p> },
        { id: 'plain', label: 'Sem contagem', content: <p>nada</p> },
      ]}
    />,
  );
}

describe('Tabs count', () => {
  it('says the count inside the tab, after its label', () => {
    renderTabs();
    expect(screen.getByRole('tab', { name: 'Itens 2' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Pagamento !' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sem contagem' })).toBeInTheDocument();
  });

  it('tones each count, neutral by default', () => {
    renderTabs();
    const tone = (name: string): string | null =>
      screen.getByRole('tab', { name }).querySelector('[data-tone]')?.getAttribute('data-tone') ?? null;
    expect(tone('Itens 2')).toBe('neutral');
    expect(tone('Pagamento !')).toBe('warning');
    expect(tone('Conversa 1 nova')).toBe('danger');
  });
});

/** What MUI paints for a raised Card in dark: the paper under its elevation overlay. */
const RAISED = '#1e1e1e';

describe('the ground of a count (FUT-8028)', () => {
  const theme = createTheme({ palette: { mode: 'dark' } });
  const wash = theme.palette.action.selected;
  const paint = (variant: 'default' | 'underline' | 'pills' | 'enclosed', selected: boolean, drawn = theme) => {
    render(
      <ThemeProvider theme={drawn}>
        <Tabs
          closeTabLabel="Fechar"
          value={selected ? 'a' : 'b'}
          onChange={() => undefined}
          variant={variant}
          items={[
            { id: 'a', label: 'A', count: { value: 2 }, content: null },
            { id: 'b', label: 'B', content: null },
          ]}
        />
      </ThemeProvider>,
    );
    const { backgroundColor, color } = getComputedStyle(screen.getByText('2'));
    return { ground: backgroundColor, ink: color };
  };

  it.each([
    ['default', true],
    ['default', false],
    ['underline', true],
    ['pills', false],
  ] as const)('%s, selected %s: the wash shows through, and reads on a raised card', (variant, selected) => {
    const { ground, ink } = paint(variant, selected);
    expect(ground).toBe(wash);
    expect(exactSeen(ink, inkOn(ground, RAISED))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(['light', 'dark'] as const)('%s, a declared 7: a see-through count is inked by a see-through text colour', (mode) => {
    const strict = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text: 7 } })));
    const { ground, ink } = paint('default', false, strict);
    const onBrand = (color: string): string => alpha(inkOn(color, strict.palette.primary.main), 1);
    expect([strict.palette.text.secondary, strict.palette.text.primary].map(onBrand)).toContain(onBrand(ink));
    expect(exactSeen(ink, inkOn(ground, strict.palette.background.paper))).toBeGreaterThanOrEqual(7);
  });

  it.each([
    ['pills', true],
    ['enclosed', true],
    ['enclosed', false],
  ] as const)('%s, selected %s: on a tab with a fill the wash is laid on the paper', (variant, selected) => {
    const { ground, ink } = paint(variant, selected);
    expect(exactSeen(ground, inkOn(wash, theme.palette.background.paper))).toBeCloseTo(1, 1);
    expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('a count on a Box a role fills (FUT-8028)', () => {
  const BOXES = ['inverse', 'primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
  const rows = (['light', 'dark'] as const).flatMap((mode) => (['default', 'underline', 'pills'] as const).flatMap((variant) => BOXES.map((bg) => [mode, variant, bg] as const)));

  it.each(rows)('%s, %s, on %s: a warning reads no lower than as typed, at rest and under the hover wash', (mode, variant, bg) => {
    const ui = createUiTheme({ mode });
    const { primary, warning } = ui.palette;
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
        <Box bg={bg} dataTestId="box">
          <Tabs closeTabLabel="Fechar" value="b" onChange={() => undefined} variant={variant} items={[{ id: 'a', label: 'A', count: { value: 2, tone: 'warning' }, content: null }, { id: 'b', label: 'B', content: null }]} />
        </Box>
      </ThemeProvider>,
    );
    const { backgroundColor: wash, color } = getComputedStyle(screen.getByText('2'));
    const typed = tintStep({ dark: warning.dark, declared: warning.declared }, 'dark');
    const box = inkOn(getComputedStyle(screen.getByTestId('box')).backgroundColor, ui.palette.background.paper);
    const grounds = [box, ...(variant === 'pills' ? [inkOn(alpha(tintOf(primary), PILL_TAB.hoverWash), box)] : [])];
    for (const ground of grounds) {
      const was = exactSeen(typed, inkOn(alpha(declaredPair(warning).main, COUNT_PILL.warningWash), ground));
      expect(exactSeen(color, inkOn(wash, ground))).toBeGreaterThanOrEqual(Math.min(ui.contrast.text, was) - 0.02);
    }
  });
});

describe('a count on the open enclosed tab of a gradient Card (FUT-8028)', () => {
  const rows = (['light', 'dark'] as const).flatMap((mode) => ([4.5, 7] as const).map((text) => [mode, text] as const));
  const disc = (ui: UiTheme, onCard: boolean): string[] => {
    const tabs = <Tabs closeTabLabel="Fechar" value="a" onChange={() => undefined} variant="enclosed" items={[{ id: 'a', label: 'A', count: { value: 2, tone: 'danger' }, content: null }, { id: 'b', label: 'B', content: null }]} />;
    render(<UiProvider theme={ui}>{onCard ? <Card variant="gradient">{tabs}</Card> : tabs}</UiProvider>);
    const { backgroundColor, color } = getComputedStyle(screen.getByText('2'));
    cleanup();
    return [backgroundColor, color];
  };

  it.each(rows)('%s, text %s: the red disc and its number are the page\'s, as the tab\'s paper is', (mode, text) => {
    const ui = createUiTheme({ mode, contrast: { text } });
    const [ground = '', ink = ''] = disc(ui, true);
    expect([ground, ink]).toEqual(disc(ui, false));
    expect(exactSeen(ground, ui.palette.background.paper)).toBeGreaterThanOrEqual(ui.contrast.nonText);
    expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text);
  });
});
