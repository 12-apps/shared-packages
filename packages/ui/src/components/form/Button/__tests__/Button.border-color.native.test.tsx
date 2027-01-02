import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { Button } from '../Button.native';
import type { ButtonProps } from '../Button.types.native';

const pressables = vi.hoisted(() => [] as Record<string, unknown>[]);
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressables.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});
beforeEach(() => {
  pressables.length = 0;
});
const handed = (): string[][] => pressables.map((props) => Object.keys(props));

/** `borderColor="divider"` on the native button (FUT-9324). */
describe.each(['light', 'dark'] as const)('Button borderColor (native), %s', (mode) => {
  const theme = createUiTheme({ mode });
  const edgeOf = (props: ButtonProps, press = false): string => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Button variant="outline" color="neutral" dataTestId="edge" {...props}>Another</Button>
      </UiProvider>,
    );
    const button = screen.getByTestId('edge');
    if (press) fireEvent.keyDown(button, { key: 'Enter' });
    const { borderTopColor } = getComputedStyle(button);
    unmount();
    return borderTopColor.replaceAll(' ', '').replace(/0\.(\d+)/, (_all, digits: string) => `0.${digits.slice(0, 2)}`);
  };
  const divider = theme.palette.divider.replaceAll(' ', '');

  it('rests in the theme divider, and in the variant border unasked', () => {
    expect(edgeOf({ borderColor: 'divider' })).toBe(divider);
    expect(edgeOf({})).not.toBe(divider);
  });

  it('keeps the variant border disabled and loading', () => {
    expect(edgeOf({ disabled: true, borderColor: 'divider' })).toBe(edgeOf({ disabled: true }));
    expect(edgeOf({ loading: true, borderColor: 'divider' })).toBe(edgeOf({ loading: true }));
  });

  it('draws the variant border pressed', () => {
    expect(edgeOf({ borderColor: 'divider' }, true)).toBe(edgeOf({}, true));
    expect(edgeOf({ borderColor: 'divider' }, true)).not.toBe(divider);
  });

  it('hands the press no prop of its look', () => {
    edgeOf({ borderColor: 'divider' });
    expect(handed().length).toBeGreaterThan(0);
    expect(handed().flat()).not.toContain('borderColor');
  });
});
