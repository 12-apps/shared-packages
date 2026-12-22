/** The native half of `Button.on-card.test.tsx`: pressed, the label read 9.07:1, then 4.12:1 (FUT-8028). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { isTranslucent } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card.native';

const SEEDS = ['rgba(21, 101, 192, 0.6)', 'rgba(233, 30, 99, 0.6)', 'rgba(14, 159, 110, 0.4)'];
const CASES = SEEDS.flatMap((seed) =>
  (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => (['solid', 'gradient'] as const).map((variant) => ({ seed, mode, text, variant })))),
);
const fillOf = (): string => getComputedStyle(screen.getByTestId('on-card')).backgroundColor;
const inkOf = (): string => getComputedStyle(screen.getByText('Abrir')).color;

describe('a filled Button of a translucent brand on a gradient Card', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each(CASES)('$variant holds $text at rest and pressed, $seed $mode', ({ seed, mode, text, variant }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: seed } });
    render(
      <UiProvider theme={theme}>
        <Card variant="gradient">
          <Button variant={variant} dataTestId="on-card">Abrir</Button>
        </Card>
      </UiProvider>,
    );
    const rest = fillOf();
    expect(isTranslucent(rest), rest).toBe(false);
    expect(exactSeen(inkOf(), rest)).toBeGreaterThanOrEqual(text);

    fireEvent.mouseDown(screen.getByTestId('on-card'));
    act(() => void vi.advanceTimersByTime(300));
    const pressed = fillOf();
    expect(pressed).not.toBe(rest);
    expect(isTranslucent(pressed), pressed).toBe(false);
    expect(exactSeen(inkOf(), pressed)).toBeGreaterThanOrEqual(text);
  });
});
