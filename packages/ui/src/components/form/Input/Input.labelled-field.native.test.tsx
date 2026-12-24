import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Input, useLabelledField } from './Input.native';
import { FormField } from '../Form/index.native';

/** A field that hands on its ref and `disabled` alone, as the native `Textarea` does. */
const Bare = React.forwardRef<TextInput, { disabled?: boolean }>(({ disabled = false }, ref) => {
  const { field, pressLabel, name, hint } = useLabelledField(ref, disabled);
  return (
    <>
      <button type="button" onClick={pressLabel}>label</button>
      <TextInput ref={field} testID="field" aria-label={name} accessibilityHint={hint} />
    </>
  );
});
Bare.displayName = 'Bare';

describe('useLabelledField (native), called with no props', () => {
  it('renders the field unnamed, and still hands on its ref and the press of its label', async () => {
    const ref = React.createRef<TextInput>();
    render(<Bare ref={ref} />);
    const field = screen.getByTestId('field');
    expect(ref.current).toBe(field);
    expect(field).not.toHaveAttribute('aria-label');
    fireEvent.click(screen.getByText('label'));
    await waitFor(() => expect(field).toHaveFocus());
  });
});

describe('the name of a native Input', () => {
  const inForm = (props: React.ComponentProps<typeof Input>): React.JSX.Element => (
    <FormField name="product" label="Produto">
      <Input id="product" {...props} />
    </FormField>
  );

  it.each([
    ['the FormLabel around it', {}, 'Produto'],
    ['its own label', { label: 'Do campo' }, 'Do campo'],
  ])('is %s, also when a wrapper hands on an aria-label it was not given', (_, props, name) => {
    render(inForm({ ...props, 'aria-label': undefined, accessibilityLabel: undefined }));
    expect(screen.getByTestId('input')).toHaveAttribute('aria-label', name);
  });

  // FUT-8116: a wrapper that hands on `label=""` or `aria-label=""` named the
  // field with nothing, so the FormLabel around it was never read.
  it.each([
    ['an empty label', { label: '' }],
    ['an empty aria-label', { 'aria-label': '' }],
    ['both empty', { label: '', 'aria-label': '' }],
  ])('is the FormLabel around it when given %s', (_, props) => {
    render(inForm(props));
    expect(screen.getByTestId('input')).toHaveAttribute('aria-label', 'Produto');
  });

  it('is its own label over an empty aria-label', () => {
    render(inForm({ label: 'Do campo', 'aria-label': '' }));
    expect(screen.getByTestId('input')).toHaveAttribute('aria-label', 'Do campo');
  });

  it('is the aria-label a caller gives, over both', () => {
    render(inForm({ label: 'Do campo', 'aria-label': 'Do chamador' }));
    expect(screen.getByTestId('input')).toHaveAttribute('aria-label', 'Do chamador');
  });
});
