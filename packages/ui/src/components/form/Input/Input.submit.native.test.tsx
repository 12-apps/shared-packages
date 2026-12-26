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

  it.each([
    ['read-only', { readOnly: true }],
    ['not editable', { editable: false }],
    ['disabled', { disabled: true }],
    ['multiline', { multiline: true, blurOnSubmit: true }],
  ] as const)('C1-3 (native): a %s field never submits', (_name, off) => {
    const onSubmit = vi.fn();
    render(
      <UiProvider>
        <Input label="Buscar" testID="busca" onSubmit={onSubmit} {...off} />
      </UiProvider>,
    );
    fireEvent.keyDown(screen.getByTestId('busca'), { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(['shiftKey', 'ctrlKey', 'altKey', 'metaKey'] as const)(
    'C1-5 (native): only a bare return key submits, not one with %s',
    (modifier) => {
      const onSubmit = vi.fn();
      render(
        <UiProvider>
          <Input label="Buscar" testID="busca" onSubmit={onSubmit} />
        </UiProvider>,
      );
      fireEvent.keyDown(screen.getByTestId('busca'), { key: 'Enter', [modifier]: true });
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );
});
