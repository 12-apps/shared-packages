import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { cardLook, changeWordStyle, markerLook, StepCardList } from './StepCardList.native';
import type { StepCardItem } from './StepCardList.types.native';
import { changeWordIsNarrow } from './StepCardList.metrics';
import { mix } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web: `testID` is `data-testid`, a `dataSet`
 * entry is a `data-*` attribute, so the ids and `data-state` match the web's.
 */
const light = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });

function steps(onChange?: () => void): StepCardItem[] {
  return [
    { id: 'size', title: 'Tamanho', state: 'done', answer: 'Grande', detail: 'R$ 40,00', onChange, changeLabel: 'Alterar', changeAriaLabel: 'Alterar tamanho' },
    { id: 'flavour', title: 'Sabor', state: 'current', children: <RNText testID="flavour-form">Escolha</RNText> },
    { id: 'drink', title: 'Bebida', state: 'todo' },
  ];
}

describe('StepCardList (native)', () => {
  it('draws one list item per step, each in the look of its state', () => {
    render(<StepCardList items={steps()} aria-label="Montar pedido" />);
    expect(screen.getByRole('list', { name: 'Montar pedido' })).toHaveAttribute('data-testid', 'step-card-list');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('step-card-list-size')).toHaveAttribute('data-state', 'done');
    expect(screen.getByTestId('step-card-list-flavour')).toHaveAttribute('data-state', 'current');
    expect(screen.getByTestId('step-card-list-flavour')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('step-card-list-drink')).toHaveAttribute('data-state', 'todo');
    expect(screen.getByTestId('step-card-list-drink')).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('step-card-list-size-answer')).toHaveTextContent('Grande');
    expect(screen.getByTestId('step-card-list-size-detail')).toHaveTextContent('R$ 40,00');
    expect(screen.getByRole('heading', { level: 2, name: 'Sabor' })).toBeInTheDocument();
    expect(screen.getByTestId('flavour-form')).toBeInTheDocument();
    expect(screen.getByText('Bebida')).toBeInTheDocument();
  });

  it('reopens a done step through its button, named by the caller', () => {
    const onChange = vi.fn();
    render(<StepCardList items={steps(onChange)} />);
    const change = screen.getByRole('button', { name: 'Alterar tamanho' });
    expect(change).toHaveAttribute('data-testid', 'step-card-list-size-change');
    expect(screen.getByTestId('step-card-list-size-change-label')).toHaveTextContent('Alterar');
    fireEvent.click(change);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('draws a done step with no onChange as plain text, with no button', async () => {
    render(<StepCardList items={steps()} />);
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(screen.getByText('1 · Tamanho')).toBeInTheDocument();
  });

  it('describes the change button by the error, and keeps the error out of its name', () => {
    const items: StepCardItem[] = [
      { id: 'cep', title: 'CEP', state: 'error', answer: '00000-000', error: 'CEP fora da área', onChange: vi.fn(), changeLabel: 'Corrigir', changeAriaLabel: 'Corrigir CEP' },
    ];
    render(<StepCardList items={items} />);
    const error = screen.getByTestId('step-card-list-cep-error');
    expect(error).toHaveTextContent('CEP fora da área');
    expect(error).toHaveAttribute('aria-hidden', 'true');
    const button = screen.getByRole('button', { name: 'Corrigir CEP' });
    expect(button.getAttribute('aria-describedby')).toBe(error.id);
    expect(error.id).not.toBe('');
  });

  it('focuses the current heading when the step arrives, never on the landing step', async () => {
    const { rerender } = render(<StepCardList items={steps()} />);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Sabor' })).not.toHaveFocus());
    const next: StepCardItem[] = [
      { id: 'size', title: 'Tamanho', state: 'done', answer: 'Grande' },
      { id: 'flavour', title: 'Sabor', state: 'done', answer: 'Calabresa' },
      { id: 'drink', title: 'Bebida', state: 'current' },
    ];
    rerender(<StepCardList items={next} />);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Bebida' })).toHaveFocus());
  });

  it('focuses the landing step when focusOnMount asks, and never in all-open mode', async () => {
    const { unmount } = render(<StepCardList items={steps()} focusOnMount headingLevel={3} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 3, name: 'Sabor' })).toHaveFocus());
    unmount();
    render(<StepCardList items={steps()} focusOnMount allOpen dataTestId="all" />);
    expect(screen.getAllByRole('heading')).toHaveLength(3);
    await waitFor(() => { for (const heading of screen.getAllByRole('heading')) expect(heading).not.toHaveFocus(); });
    expect(screen.getByTestId('all-size')).toHaveAttribute('data-state', 'open');
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(screen.getByTestId('all-flavour')).not.toHaveAttribute('aria-current');
  });

  it('gives two lists distinct error ids', () => {
    const items: StepCardItem[] = [{ id: 'cep', title: 'CEP', state: 'error', error: 'Erro', onChange: vi.fn(), changeAriaLabel: 'Corrigir' }];
    render(
      <>
        <StepCardList items={items} dataTestId="a" />
        <StepCardList items={items} testID="b" />
      </>,
    );
    expect(screen.getByTestId('a-cep-error').id).not.toBe(screen.getByTestId('b-cep-error').id);
  });

  it('reads the web’s numbers for the marker, the card and the change word', () => {
    expect(markerLook(light, 'done')).toMatchObject({ circle: { backgroundColor: light.palette.primary.main }, ink: light.palette.primary.contrastText });
    expect(markerLook(light, 'invalid').circle).toMatchObject({ borderColor: light.palette.danger.main });
    expect(markerLook(light, 'todo')).toMatchObject({ circle: { borderColor: light.palette.divider }, ink: light.palette.text.primary });
    expect(cardLook(light, 'todo')).toMatchObject({ borderStyle: 'dashed', backgroundColor: light.palette.action.hover, borderRadius: 12 });
    expect(cardLook(light, 'current')).toMatchObject({ padding: 14, overflow: 'visible' });
    expect(cardLook(light, 'done')).toMatchObject({ padding: 0, overflow: 'hidden' });
    expect(changeWordStyle(light, false)).toMatchObject({ color: light.palette.primary.dark, paddingHorizontal: 8, fontWeight: '600' });
    expect(changeWordStyle(dark, true)).toMatchObject({ color: mix(dark.palette.primary.light, dark.palette.text.primary, 0.5), paddingHorizontal: 4 });
    expect(changeWordIsNarrow(null, light.breakpoints.sm)).toBe(false);
    expect(changeWordIsNarrow(light.breakpoints.sm, light.breakpoints.sm)).toBe(true);
    expect(changeWordIsNarrow(light.breakpoints.sm + 1, light.breakpoints.sm)).toBe(false);
  });
});
