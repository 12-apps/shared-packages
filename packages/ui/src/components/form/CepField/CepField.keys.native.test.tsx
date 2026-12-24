import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { TextInput } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { CepField } from './CepField.native';
import { PT_BR_CEP_FIELD_COPY as copy } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';

const field = (): HTMLElement => screen.getByTestId('cep-field-postalCode');

describe('the keyboard and the handle of CepField (native)', () => {
  it('hands the text field its handle, its key and what the key does', async () => {
    const handle = React.createRef<TextInput>();
    const onSubmitEditing = vi.fn();
    render(
      <UiProvider>
        <CepField copy={copy} value="" onChange={vi.fn()} inputRef={handle} enterKeyHint="next" onSubmitEditing={onSubmitEditing} />
      </UiProvider>,
    );
    act(() => handle.current?.focus());
    await waitFor(() => expect(field()).toHaveFocus());
    expect(field()).toHaveAttribute('enterkeyhint', 'next');
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onSubmitEditing).toHaveBeenCalledTimes(1);
  });
});
