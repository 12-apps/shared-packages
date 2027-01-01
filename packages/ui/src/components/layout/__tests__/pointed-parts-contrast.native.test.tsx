import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, it, vi } from 'vitest';

import { expectRead, FILLS, groundsOf, THEMES } from './pointed-parts-contrast.cases';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Box } from '../Box/Box.native';
import { TargetCard } from '../TargetCard/TargetCard.native';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe.each(THEMES)('a TargetCard under a finger, %s', (_name, theme) => {
  it('shows its border beside what lies around it and its own ground', () => {
    for (const fill of FILLS) {
      for (const look of [{}, { bg: 'selected' }, { tint: { color: 'primary', alpha: 0.12 } }] as const) {
        render(
          <UiProvider theme={theme}>
            <Box {...fill} testID="around"><TargetCard heading="Pix" onClick={() => undefined} {...look} testID="part" /></Box>
          </UiProvider>,
        );
        const grounds = groundsOf(theme, screen.getByTestId('around'), fill !== undefined);
        fireEvent.mouseDown(screen.getByTestId('part'), { button: 0, buttons: 1 });
        act(() => void vi.advanceTimersByTime(500));
        const { borderTopColor, backgroundColor } = getComputedStyle(screen.getByTestId('part'));
        expectRead(theme, 'nonText', borderTopColor, grounds);
        expectRead(theme, 'nonText', borderTopColor, grounds, [backgroundColor]);
        cleanup();
      }
    }
  });
});
