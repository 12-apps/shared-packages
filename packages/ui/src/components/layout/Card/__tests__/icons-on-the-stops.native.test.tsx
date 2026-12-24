import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { EmptyState } from '../../../data-display/EmptyState/EmptyState.native';
import { FilterTrigger } from '../../ContentToolbar/index.native';
import { Card } from '../Card.native';

const theme = createUiTheme({ mode: 'dark' });
const onCard = (children: React.ReactNode): void => {
  render(<UiProvider theme={theme}><Card variant="gradient">{children}</Card></UiProvider>);
};
const inkOfIcon = (button: HTMLElement): string => button.querySelector('path')?.getAttribute('fill') ?? '';
const rgb = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

/** An icon a component gives its own Button wears that button's ink, whatever the Card made of it (FUT-8028). */
describe('a Button\'s icon on a dark gradient Card (native)', () => {
  it('is the ink of an EmptyState\'s solid action', () => {
    onCard(<EmptyState title="Vazio" createLabel="Criar" onCreate={() => undefined} />);
    const button = screen.getByTestId('empty-state-create-button');
    expect(rgb(inkOfIcon(button))).toBe(within(button).getByText('Criar').style.color);
  });

  it.each([true, false])('is the ink of the "Filtros" toggle, active %s', (hasActiveFilters) => {
    onCard(<FilterTrigger open={false} onOpenChange={() => undefined} hasActiveFilters={hasActiveFilters} />);
    const button = screen.getByTestId('toggle-filters-btn');
    expect(rgb(inkOfIcon(button))).toBe(within(button).getByText('Filtros').style.color);
  });
});
