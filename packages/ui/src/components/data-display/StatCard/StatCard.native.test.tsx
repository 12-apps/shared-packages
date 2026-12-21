import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

import { StatCard } from './StatCard.native';
import type { StatCardProps } from './StatCard.types.native';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const draw = (props: Partial<StatCardProps> = {}, mode: 'light' | 'dark' = 'light') =>
  render(
    <UiProvider theme={{ mode }}>
      <StatCard label="Receita" value="R$ 12.480,00" dataTestId="kpi" {...props} />
    </UiProvider>,
  );

const inkOf = (text: string): string => getComputedStyle(screen.getByText(text)).color;

/** The card's own parts in the order drawn: what is there, and so what is not. */
const parts = (): Array<string | null> =>
  Array.from(screen.getByTestId('kpi').querySelectorAll('[data-testid]'), (part) => part.getAttribute('data-testid'));

describe('StatCard (native)', () => {
  afterEach(cleanup);

  it('is a group named by its label, with the figure and no empty slots', () => {
    draw();
    expect(screen.getByRole('group', { name: 'Receita' })).toBe(screen.getByTestId('kpi'));
    expect(screen.getByTestId('kpi-value')).toHaveTextContent('R$ 12.480,00');
    expect(parts()).toEqual(['kpi-label', 'kpi-value']);
  });

  it('answers to every spelling of the test id, else to its own name', () => {
    draw({ dataTestId: undefined, testID: 'mine' });
    expect(screen.getByTestId('mine-label')).toBeInTheDocument();
    cleanup();
    draw({ dataTestId: undefined });
    expect(screen.getByTestId('stat-card')).toBeInTheDocument();
  });

  it('draws a number, a zero and a node as the value', () => {
    draw({ value: 0 });
    expect(screen.getByTestId('kpi-value')).toHaveTextContent('0');
    cleanup();
    draw({ value: <Text>sob consulta</Text> });
    expect(screen.getByTestId('kpi-value')).toHaveTextContent('sob consulta');
  });

  it.each([
    ['up', 'positive', 'Increase of 12% vs. ontem'],
    ['down', 'negative', 'Decrease of 12% vs. ontem'],
    ['neutral', 'neutral', 'Change of 12% vs. ontem'],
  ] as const)('reads a delta going %s as %s', (direction, tone, sentence) => {
    draw({ delta: { value: '12%', direction, label: 'vs. ontem' } });
    const row = screen.getByTestId('kpi-delta');
    expect(row).toHaveAttribute('data-direction', direction);
    expect(row).toHaveAttribute('data-tone', tone);
    expect(screen.getByLabelText(sentence)).toHaveTextContent('12%');
    expect(row.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it("takes the caller's tone and sentence over the direction's", () => {
    draw({ delta: { value: '+9,4%', direction: 'up', tone: 'negative', ariaLabel: 'Alta de 9,4%' } });
    expect(screen.getByTestId('kpi-delta')).toHaveAttribute('data-direction', 'up');
    expect(screen.getByTestId('kpi-delta')).toHaveAttribute('data-tone', 'negative');
    expect(screen.getByLabelText('Alta de 9,4%')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('draws a fall in amber at 4.5:1 in %s', (mode) => {
    draw({ delta: { value: '-8,2%', direction: 'down' } }, mode);
    const ink = inkOf('-8,2%');
    const [r = 0, g = 0, b = 0] = (ink.match(/\d+/g) ?? []).map(Number);
    expect(Math.min(r, g)).toBeGreaterThan(b);
    expect(getContrastRatio(ink, createUiTheme({ mode }).palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });

  it('while loading swaps the figures for skeletons, keeps the label and says it is busy', () => {
    draw({ loading: true, delta: { value: '12%', direction: 'up' } });
    expect(screen.getByTestId('kpi')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('kpi-label')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('kpi-label')).toHaveTextContent('Receita');
    expect(parts()).toEqual(['kpi-label', 'kpi-value-skeleton', 'kpi-delta-skeleton']);
    cleanup();
    draw({ loading: true });
    expect(parts()).toEqual(['kpi-label', 'kpi-value-skeleton']);
  });

  it('hides the icon from a screen reader and shows the hint', () => {
    draw({ icon: <Icon name="ArrowUpward" />, hint: 'Últimos 30 dias' });
    expect(screen.getByTestId('kpi-icon')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('kpi-hint')).toHaveTextContent('Últimos 30 dias');
  });

  it('sets a text icon in a Text of its own, in the label ink', () => {
    draw({ icon: '★' });
    const slot = screen.getByTestId('kpi-icon');
    // React Native throws on a bare string in a View; react-native-web only draws it unstyled.
    expect([...slot.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)).toEqual([]);
    expect(slot).toHaveTextContent('★');
    expect(inkOf('★')).toBe(inkOf('Receita'));
  });
});
