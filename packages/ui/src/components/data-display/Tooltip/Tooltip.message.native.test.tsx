import { render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { Input } from '../../form/Input/Input.native';
import { FormControl, FormMessage } from '../../form/Form/index.native';
import { NumberField } from '../../form/NumberField/NumberField.native';

/** react-native-web drops `accessibilityHint` before the DOM: what the field and the wrapper are handed is kept here. */
const handed = vi.hoisted(() => ({ field: undefined as unknown, pressable: undefined as unknown }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (name: 'field' | 'pressable', Real: unknown) => {
    const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      handed[name] = props.accessibilityHint;
      return createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
    Kept.displayName = name;
    return Kept;
  };
  return { ...native, TextInput: kept('field', native.TextInput), Pressable: kept('pressable', native.Pressable) };
});

const TITLE = 'Só números';
const MESSAGE = 'CEP inválido';
const noop = (): void => undefined;

/** A field a message describes, under a tooltip. */
function Described({ children, message = MESSAGE }: { children: React.ReactElement; message?: string | null }): React.JSX.Element {
  return (
    <FormControl>
      {children}
      {message === null ? null : <FormMessage id="status">{message}</FormMessage>}
    </FormControl>
  );
}

const input = (title: string, hint?: string): React.JSX.Element => (
  <Tooltip title={title}>
    <Input aria-describedby="status" onChangeText={noop} accessibilityHint={hint} />
  </Tooltip>
);

const count = (title: string, hint?: string): React.JSX.Element => (
  <Tooltip title={title}>
    <NumberField aria-describedby="status" value={5} onChange={noop} hint={hint} />
  </Tooltip>
);

afterEach(() => {
  handed.field = undefined;
  handed.pressable = undefined;
});

describe.each([
  ['Input', input],
  ['NumberField', count],
])('the hint of a %s under a Tooltip', (_name, field) => {
  it('is the message and then the title', () => {
    render(<Described>{field(TITLE)}</Described>);
    expect(handed.field).toBe(`${MESSAGE} ${TITLE}`);
  });

  it('is the message with no title', () => {
    render(<Described>{field('')}</Described>);
    expect(handed.field).toBe(MESSAGE);
  });

  it('is the title with no message', () => {
    render(<Described message={null}>{field(TITLE)}</Described>);
    expect(handed.field).toBe(TITLE);
  });

  it("is the caller's own over both", () => {
    render(<Described>{field(TITLE, 'Do chamador')}</Described>);
    expect(handed.field).toBe('Do chamador');
  });

  it('follows the message as it changes, appears and leaves', () => {
    const tree = (message: string | null): React.JSX.Element => <Described message={message}>{field(TITLE)}</Described>;
    const { rerender } = render(tree(null));
    for (const message of [MESSAGE, 'Buscando', null]) {
      rerender(tree(message));
      expect(handed.field).toBe(message === null ? TITLE : `${message} ${TITLE}`);
    }
  });
});

describe('the wrapper of a field it covers', () => {
  it('reads the message before the title, as it stands in for the field', () => {
    render(
      <Described>
        <Tooltip title={TITLE}>
          <Input aria-describedby="status" />
        </Tooltip>
      </Described>,
    );
    expect(handed.pressable).toBe(`${MESSAGE} ${TITLE}`);
  });
});
