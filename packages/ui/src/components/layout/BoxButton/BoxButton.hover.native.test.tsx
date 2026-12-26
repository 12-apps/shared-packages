import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** Every props object a `Pressable` was given: react-native-web drops an unknown prop without a trace, so the DOM cannot tell. */
const pressableSpy = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressableSpy(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

const { BoxButton } = await import('./index.native');

afterEach(() => {
  pressableSpy.mockClear();
});

/** What the element draws with: its classes and its inline style. */
const drawn = (element: HTMLElement): string => `${element.className}|${element.getAttribute('style') ?? ''}`;

describe.each(['light', 'dark'] as const)('BoxButton (native, %s): hover="shade"', (mode) => {
  const theme = createUiTheme({ mode });

  it('shade changes no style, at rest or pressed', () => {
    render(
      <UiProvider theme={theme}>
        <BoxButton type="button" hover="shade" bg="soft-success" bordered borderStyle="dashed" borderColor="success" p={2} testID="shaded" />
        <BoxButton type="button" bg="soft-success" bordered borderStyle="dashed" borderColor="success" p={2} testID="plain" />
      </UiProvider>,
    );
    const shaded = screen.getByTestId('shaded');
    const plain = screen.getByTestId('plain');
    expect(drawn(shaded)).toBe(drawn(plain));
    expect(getComputedStyle(shaded).filter).toBe(getComputedStyle(plain).filter);
    const rest = drawn(shaded);
    fireEvent.mouseEnter(shaded);
    fireEvent.mouseDown(shaded);
    expect(drawn(shaded)).toBe(rest);
    fireEvent.mouseUp(shaded);
    expect(drawn(shaded)).toBe(rest);
  });

  it('hover reaches no Pressable prop', () => {
    render(
      <UiProvider theme={theme}>
        <BoxButton type="button" hover="shade" testID="shaded" />
      </UiProvider>,
    );
    expect(screen.getByTestId('shaded').getAttributeNames()).not.toContain('hover');
    const given = pressableSpy.mock.calls.map(([props]) => props).filter((props) => props.testID === 'shaded');
    expect(given.length).toBeGreaterThan(0);
    for (const props of given) expect(Object.keys(props)).not.toContain('hover');
  });
});
