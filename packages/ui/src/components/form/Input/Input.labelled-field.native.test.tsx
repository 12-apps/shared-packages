import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { describe, expect, it } from 'vitest';

import { useLabelledField } from './Input.native';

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
