import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const handed = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());
const os = vi.hoisted(() => vi.fn<() => string>());
// react-native-web drops `adjustsFontSizeToFit`, so what React Native is handed is read at its door.
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Seen = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    handed(props);
    return createElement(native.Text as never, { ...props, ref } as never);
  });
  Seen.displayName = 'Text';
  return { ...native, Text: Seen, Platform: { get OS() { return os(); } } };
});

import { Text } from './Text.native';

/** `fitLine` on native (FUT-9782): the platform shrinks the one line, where the web measures it. */
const given = (): unknown => handed.mock.lastCall?.[0];

beforeEach(() => {
  handed.mockReset();
  os.mockReset().mockReturnValue('ios');
});

it('is one line whose font shrinks to the box, far enough that no figure is cut before it', () => {
  render(<Text variant="figure" size={44} fitLine testID="lead">R$ 999.999.999,99</Text>);
  expect(screen.getByTestId('lead').textContent).toBe('R$ 999.999.999,99');
  expect(given()).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.1 });
  expect(given()).not.toHaveProperty('fitLine');
  expect(given()).not.toHaveProperty('ellipsizeMode');
});

it('wins over a clamp, and a text that did not ask shrinks nothing', () => {
  render(<Text fitLine truncate lines={3}>R$ 1,00</Text>);
  expect(given()).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  render(<Text truncate>R$ 1,00</Text>);
  expect(given()).not.toHaveProperty('adjustsFontSizeToFit');
  expect(given()).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
});

describe('drawn in a browser', () => {
  beforeEach(() => {
    os.mockReturnValue('web');
  });

  it('wraps whole, where nothing shrinks it and one line would cut it', () => {
    render(<Text fitLine truncate>R$ 999.999.999,99</Text>);
    for (const cut of ['numberOfLines', 'ellipsizeMode', 'adjustsFontSizeToFit']) expect(given()).not.toHaveProperty(cut);
  });
});

it('counts as a block where a component lays its children out by that, as on the web', () => {
  const { inlineLevel } = Text as unknown as { inlineLevel: (props: object) => boolean };
  expect(inlineLevel({ fitLine: true })).toBe(false);
  expect(inlineLevel({})).toBe(true);
});
