import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { TextInput } from 'react-native';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxInput } from './index.native';
import type { TextChangeEvent } from '../../../platform/text-change.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

describe('BoxInput (native)', () => {
  it('is a text field laid out by the box props, whose change reads as the web one', () => {
    const onChange = vi.fn();
    const onChangeText = vi.fn();
    render(
      <BoxInput aria-label="CEP" p={1} bordered value="" dataTestId="cep" onChange={(event) => onChange(event.target.value)} onChangeText={onChangeText} />,
    );
    const field = screen.getByRole('textbox', { name: 'CEP' });
    expect(field).toBe(screen.getByTestId('cep'));
    expect(field).toHaveStyle({ paddingTop: '8px', borderTopWidth: '1px' });
    fireEvent.change(field, { target: { value: '01310' } });
    expect(onChange).toHaveBeenCalledWith('01310');
    expect(onChangeText).toHaveBeenCalledWith('01310');
  });

  it("picks the keyboard by type, and the caller's inputMode wins", () => {
    render(
      <>
        <BoxInput type="email" testID="email" />
        <BoxInput type="password" testID="password" />
        <BoxInput type="tel" inputMode="numeric" testID="own" />
        <BoxInput testID="text" />
      </>,
    );
    expect(screen.getByTestId('email')).toHaveAttribute('type', 'email');
    expect(screen.getByTestId('password')).toHaveAttribute('type', 'password');
    expect(screen.getByTestId('own')).toHaveAttribute('inputmode', 'numeric');
    // No type is a plain field: react-native-web writes none, which a browser reads as text.
    expect(screen.getByTestId('text')).not.toHaveAttribute('type');
  });

  it('writes in the ink of its theme, and a placeholder a shade lighter', () => {
    const theme = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <BoxInput testID="dark" placeholder="CEP" />
      </UiProvider>,
    );
    expect(screen.getByTestId('dark')).toHaveStyle({ color: theme.palette.text.primary, '--placeholderTextColor': theme.palette.text.secondary });
  });

  it('cannot be typed in while disabled or inert, and says so', () => {
    render(
      <>
        <BoxInput disabled testID="off" />
        <BoxInput inert testID="inert" />
        <BoxInput editable={false} testID="read" />
        <BoxInput required testID="on" />
      </>,
    );
    for (const id of ['off', 'inert']) {
      expect(screen.getByTestId(id)).toHaveAttribute('aria-disabled', 'true');
      expect(screen.getByTestId(id)).toHaveAttribute('readonly');
    }
    expect(screen.getByTestId('read')).toHaveAttribute('readonly');
    expect(screen.getByTestId('on')).not.toHaveAttribute('readonly');
    expect(screen.getByTestId('on')).toHaveAttribute('aria-required', 'true');
  });

  it('types the shapes a shared screen writes, and refuses what is not text', () => {
    const nodes = [
      <BoxInput
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<TextInput | null>();
        }}
        onChange={(event) => {
          expectTypeOf(event).toEqualTypeOf<TextChangeEvent>();
        }}
        maxLength={8}
        placeholder="CEP"
      />,
      <BoxInput onChange={(event: { target: { value: string } }) => void event} />,
      // @ts-expect-error not text
      <BoxInput type="color" />,
      // @ts-expect-error not text
      <BoxInput type="range" />,
      // @ts-expect-error not text
      <BoxInput type="radio" />,
      // @ts-expect-error not text
      <BoxInput type="checkbox" />,
      // @ts-expect-error not text
      <BoxInput type="file" />,
      // @ts-expect-error a file field's
      <BoxInput accept="image/*" />,
      // @ts-expect-error an input holds no children
      <BoxInput>x</BoxInput>,
      // @ts-expect-error `sx` is the web's
      <BoxInput sx={{ p: 1 }} />,
    ];
    expect(nodes).toHaveLength(10);
  });
});
