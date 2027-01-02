import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { expectCardRead, IN_FILL, SEEN_THROUGH } from './card-in-fill.cases';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { Box } from '../../Box/Box.native';
import { THEMES } from '../../__tests__/pointed-parts-contrast.cases';
import { Card } from '../Card.native';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ground = (): string => getComputedStyle(screen.getByTestId('part')).backgroundColor;

describe.each(THEMES)('a Card a filled Box shows through, %s', (_name, theme) => {
  it.each(SEEN_THROUGH)('reads at the number the theme asks for: %o', (look) => {
    for (const fill of IN_FILL) {
      render(
        <UiProvider theme={theme}>
          <Box {...fill} testID="around"><Card {...look} testID="part">Delivery</Card></Box>
        </UiProvider>,
      );
      const grounds = [ground()];
      if (look.interactive) {
        fireEvent.mouseDown(screen.getByTestId('part'), { button: 0, buttons: 1 });
        act(() => void vi.advanceTimersByTime(500));
        grounds.push(ground());
        expect(grounds[1]).not.toBe(grounds[0]);
      }
      const opacity = Number(getComputedStyle(screen.getByTestId('part')).opacity || 1);
      expectCardRead(theme, getComputedStyle(screen.getByTestId('around')).backgroundColor, { ink: getComputedStyle(screen.getByText('Delivery')).color, grounds, opacity });
      cleanup();
    }
  });

  it('is as faint as ever on the page', () => {
    render(<UiProvider theme={theme}><Card loading testID="part">Delivery</Card></UiProvider>);
    expect(getComputedStyle(screen.getByTestId('part')).opacity).toBe('0.6');
  });
});
