import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text as RNText } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { cardLook, changeWordStyle, focusRingLook, markerLook, StepCardList, todoRowLook } from './StepCardList.native';
import type { StepCardItem } from './StepCardList.types.native';
import { changeWordIsNarrow } from './StepCardList.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { inkOn } from '../../../tokens/hold-contrast';
import { roleMark, roleSelectedWord } from '../../../tokens/role-paint';
import { withStepInk } from '../../../tokens/role-step';
import { createUiTheme } from '../../../tokens/theme';
import { expectRead, FILLS, THEMES } from '../../layout/__tests__/pointed-parts-contrast.cases';
import { Box } from '../../layout/Box/Box.native';

/**
 * Rendered through react-native-web: `testID` is `data-testid`, a `dataSet`
 * entry is a `data-*` attribute, so the ids and `data-state` match the web's.
 */
/** react-native-web drops `accessibilityHint` and `accessibilityState`: what a device would read is kept here. */
const sent = vi.hoisted((): Array<Record<string, unknown>> => []);

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  const record = <P extends object>(Primitive: React.ComponentType<P>) =>
    React.forwardRef<unknown, P>((props, ref) => {
      sent.push(props as Record<string, unknown>);
      return React.createElement(Primitive, { ...props, ref } as P);
    });
  return { ...actual, Pressable: record(actual.Pressable), Text: record(actual.Text), View: record(actual.View) };
});

/** The words of every heading drawn so far. */
function headingsDrawn(): unknown[] {
  return [...new Set(sent.filter((props) => props.role === 'heading').map((props) => props.children))];
}

/** The last props a heading was drawn with, by its words. */
function headingDrawn(title: string): Record<string, unknown> {
  const found = sent.filter((props) => props.role === 'heading' && props.children === title).at(-1);
  if (!found) throw new Error(`no heading was drawn as ${title}`);
  return found;
}

/** The last props a primitive was drawn with, by its `testID`. */
function drawnWith(testId: string): Record<string, unknown> {
  const found = sent.filter((props) => props.testID === testId).at(-1);
  if (!found) throw new Error(`nothing was drawn as ${testId}`);
  return found;
}

/** A hex as the browser reports it. */
const rgb = (color: string): string => inkOn('rgba(0, 0, 0, 0)', color);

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
  beforeEach(() => {
    sent.length = 0;
  });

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

  it('hands a device the error as the change button’s hint, and no hint to a right answer', () => {
    const items: StepCardItem[] = [
      { id: 'cep', title: 'CEP', state: 'error', answer: '00000-000', error: 'CEP fora da área', onChange: vi.fn(), changeAriaLabel: 'Corrigir CEP' },
      { id: 'size', title: 'Tamanho', state: 'done', answer: 'Grande', onChange: vi.fn(), changeAriaLabel: 'Alterar tamanho' },
    ];
    render(<StepCardList items={items} />);
    expect(drawnWith('step-card-list-cep-change').accessibilityHint).toBe('CEP fora da área');
    expect(drawnWith('step-card-list-size-change').accessibilityHint).toBeUndefined();
  });

  it('hands a device the current step as selected, and no other step', () => {
    render(<StepCardList items={steps(vi.fn())} />);
    // On the heading, the accessible element `focusOn` lands on; the list item is no accessibility element.
    expect(headingDrawn('Sabor').accessibilityState).toEqual({ selected: true });
    // Android makes a Text an accessibility element only when it is pressable, or `accessible`.
    expect(headingDrawn('Sabor').accessible).toBe(true);
    expect(drawnWith('step-card-list-flavour').accessibilityState).toBeUndefined();
    expect(drawnWith('step-card-list-size-change').accessibilityState).toBeUndefined();
    expect(headingsDrawn()).toEqual(['Sabor']);
    render(<StepCardList items={steps()} allOpen dataTestId="all" />);
    for (const title of ['Tamanho', 'Sabor', 'Bebida']) expect(headingDrawn(title).accessibilityState).toBeUndefined();
  });

  it('rings the change button in primary for a keyboard, inset 2px, and drops it on blur', async () => {
    const focusVisible = vi.spyOn(Element.prototype, 'matches').mockReturnValue(true);
    render(<StepCardList items={steps(vi.fn())} />);
    const change = screen.getByRole('button', { name: 'Alterar tamanho' });
    expect(change.style.outlineWidth).toBe('0px');
    fireEvent.focusIn(change);
    await waitFor(() => expect(change.style.outlineWidth).toBe('2px'));
    expect(change.style.outlineOffset).toBe('-2px');
    expect(change.style.outlineStyle).toBe('solid');
    fireEvent.focusOut(change);
    await waitFor(() => expect(change.style.outlineWidth).toBe('0px'));
    focusVisible.mockRestore();
    expect(focusRingLook(dark, true)).toMatchObject({ outlineColor: roleMark(dark, dark.palette.primary), outlineWidth: 2 });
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
    expect(cardLook(light, 'todo')).toEqual({ borderStyle: 'dashed', borderColor: light.palette.divider, borderRadius: 12, padding: 0, overflow: 'visible' });
    expect(todoRowLook(light)).toMatchObject({ margin: -1, paddingHorizontal: 15, paddingVertical: 13, borderRadius: 12, backgroundColor: light.palette.action.hover });
    expect(cardLook(light, 'current')).toMatchObject({ padding: 14, overflow: 'visible' });
    expect(cardLook(light, 'done')).toMatchObject({ padding: 0, overflow: 'hidden' });
    expect(changeWordStyle(light, false)).toMatchObject({ color: light.palette.primary.dark, paddingHorizontal: 8, fontWeight: '600' });
    expect(changeWordStyle(dark, true)).toMatchObject({ color: roleSelectedWord(withStepInk(dark, dark.palette.primary)), paddingHorizontal: 4 });
    expect(changeWordIsNarrow(null, light.breakpoints.sm)).toBe(false);
    expect(changeWordIsNarrow(light.breakpoints.sm, light.breakpoints.sm)).toBe(true);
    expect(changeWordIsNarrow(light.breakpoints.sm + 1, light.breakpoints.sm)).toBe(false);
  });

  it.each(THEMES)('keeps a card its paper under the wash of a step still to come, in a filled Box too, %s', (_name, theme) => {
    for (const around of FILLS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Box {...around}>
            <StepCardList items={[{ id: 'pay', title: 'Payment', state: 'todo' }]} dataTestId="steps" />
          </Box>
        </UiProvider>,
      );
      const card = getComputedStyle(screen.getByTestId('steps-pay').firstElementChild as Element).backgroundColor;
      expect(card).toBe(rgb(theme.palette.background.paper));
      expectRead(theme, 'text', getComputedStyle(screen.getByText('Payment')).color, [card], [theme.palette.action.hover]);
      unmount();
    }
  });
});
