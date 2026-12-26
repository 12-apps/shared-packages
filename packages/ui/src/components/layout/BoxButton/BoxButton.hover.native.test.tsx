import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { BoxButton } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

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
  });
});
