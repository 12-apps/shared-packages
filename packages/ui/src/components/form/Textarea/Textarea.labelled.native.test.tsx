import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { TextInput, TextInputProps } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Textarea } from './Textarea.native';
import { FormControl, FormLabel, FormMessage } from '../Form/index.native';

/** The props the box was last handed: react-native-web drops the ones only a device reads. */
const handed = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));

vi.mock('react-native', async (importOriginal) => {
  const original = await importOriginal<typeof import('react-native')>();
  const react = await import('react');
  const Field = react.forwardRef<TextInput, TextInputProps>((props, ref) => {
    handed.props = props as Record<string, unknown>;
    return react.createElement(original.TextInput, { ...props, ref });
  });
  return { ...original, TextInput: Field };
});

const around = (field: React.JSX.Element): React.JSX.Element => (
  <FormControl>
    <FormLabel htmlFor="obs">Observações</FormLabel>
    {field}
    <FormMessage id="obs-status">Vai na comanda</FormMessage>
  </FormControl>
);
const box = (): HTMLElement => screen.getByRole('textbox');
const pressLabel = (): void => void fireEvent.click(screen.getByText('Observações'));

beforeEach(() => {
  handed.props = {};
});

describe('Textarea (native) with a FormLabel and a FormMessage around it', () => {
  it('is named by the label and described by the message', async () => {
    render(around(<Textarea id="obs" aria-describedby="obs-status" />));
    await waitFor(() => expect(box()).toHaveAttribute('aria-label', 'Observações'));
    expect(handed.props.accessibilityHint).toBe('Vai na comanda');
  });

  it('is focused by a press on the label', async () => {
    render(around(<Textarea id="obs" />));
    pressLabel();
    await waitFor(() => expect(box()).toHaveFocus());
  });

  it('hands the caller its ref still, and keeps its text when the message changes', () => {
    const ref = React.createRef<TextInput>();
    const { rerender } = render(around(<Textarea ref={ref} id="obs" defaultValue="Sem cebola" />));
    expect(ref.current).toBe(box());
    rerender(around(<Textarea ref={ref} id="obs" defaultValue="Sem cebola" aria-describedby="obs-status" />));
    expect(handed.props.accessibilityHint).toBe('Vai na comanda');
    expect(box()).toHaveValue('Sem cebola');
  });

  it('keeps a label of its own over the one around it', () => {
    render(around(<Textarea id="obs" label="Recado" />));
    expect(box()).toHaveAttribute('aria-label', 'Recado');
  });

  it('keeps an aria-label over both', () => {
    render(around(<Textarea id="obs" label="Recado" aria-label="Recado da mesa" />));
    expect(box()).toHaveAttribute('aria-label', 'Recado da mesa');
  });

  it('takes the name around it when its own label is empty, which draws nothing', () => {
    render(around(<Textarea id="obs" label="" />));
    expect(box()).toHaveAttribute('aria-label', 'Observações');
  });

  it('is named and described but not focused by the label while disabled', async () => {
    render(around(<Textarea id="obs" aria-describedby="obs-status" disabled />));
    pressLabel();
    await waitFor(() => expect(box()).not.toHaveFocus());
    expect(box()).toHaveAttribute('aria-label', 'Observações');
    expect(handed.props.accessibilityHint).toBe('Vai na comanda');
  });

  it('is neither named, described nor focused when no id joins them', async () => {
    render(around(<Textarea id="outro" aria-describedby="outro-status" />));
    pressLabel();
    await waitFor(() => expect(box()).not.toHaveFocus());
    expect(box()).not.toHaveAttribute('aria-label');
    expect(handed.props.accessibilityHint).toBeUndefined();
  });

  it('takes no name and no hint outside a FormControl', () => {
    render(<Textarea id="obs" aria-describedby="obs-status" />);
    expect(box()).not.toHaveAttribute('aria-label');
    expect(handed.props.accessibilityHint).toBeUndefined();
  });
});
