import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccessibilityInfo, Animated } from 'react-native';

import * as collapsible from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const { CollapsibleChevron } = collapsible;
const theme = createUiTheme({ mode: 'light' });
const tree = (open: boolean) => (
  <UiProvider theme={theme}>
    <CollapsibleChevron open={open} dataTestId="c" />
  </UiProvider>
);
const turned = (): string => screen.getByTestId('c').parentElement?.style.transform ?? '';

describe('CollapsibleChevron (native)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('points down closed and up open, with no turn on the first frame', () => {
    const { unmount } = render(tree(false));
    expect(turned()).toBe('rotate(0deg)');
    unmount();
    render(tree(true));
    expect(turned()).toBe('rotate(180deg)');
  });

  it('is drawn open from the first markup, before any effect runs', () => {
    expect(renderToString(tree(true))).toContain('rotate(180deg)');
    expect(renderToString(tree(false))).toContain('rotate(0deg)');
  });

  it.each([
    { reduced: false, duration: 150 },
    { reduced: true, duration: 0 },
  ])('turns in $duration ms when less motion asked for is $reduced', async ({ reduced, duration }) => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    const timing = vi.spyOn(Animated, 'timing');
    const { rerender } = render(tree(false));
    await act(async () => {
      await Promise.resolve();
    });
    rerender(tree(true));
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 1, duration });
    await waitFor(() => expect(turned()).toBe('rotate(180deg)'));
  });

  it('is 20px in the quiet text ink, a drawing no screen reader reads', () => {
    render(tree(false));
    const glyph = screen.getByTestId('c');
    expect(glyph).toHaveAttribute('width', '20');
    expect(glyph).toHaveAttribute('fill', theme.palette.text.secondary);
    expect(glyph.parentElement).toHaveAttribute('aria-hidden', 'true');
  });
});
