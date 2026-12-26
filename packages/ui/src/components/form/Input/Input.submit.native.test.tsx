/**
 * `onSubmit` ON A DEVICE (FUT-8746): the keyboard's return key, which React
 * Native tells as `onSubmitEditing`. The caller's own `onSubmitEditing` still
 * runs, first, and the field keeps the focus (`blurOnSubmit` stays false).
 * In this lane react-native-web tells the return key on an Enter keydown.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import { UiProvider } from '../../../provider/UiProvider.native';

describe('Input (native): onSubmit', () => {
  it('calls onSubmit on the return key, after the caller onSubmitEditing', () => {
    const order: string[] = [];
    const onSubmit = vi.fn(() => order.push('submit'));
    const onBlur = vi.fn();
    render(
      <UiProvider>
        <Input label="Buscar" testID="busca" onSubmit={onSubmit} onBlur={onBlur} onSubmitEditing={() => order.push('own')} />
      </UiProvider>,
    );
    fireEvent.keyDown(screen.getByTestId('busca'), { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['own', 'submit']);
    expect(onBlur).not.toHaveBeenCalled();
  });

  it('does not submit on another key', () => {
    const onSubmit = vi.fn();
    render(
      <UiProvider>
        <Input label="Buscar" testID="busca" onSubmit={onSubmit} />
      </UiProvider>,
    );
    fireEvent.keyDown(screen.getByTestId('busca'), { key: 'a' });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
