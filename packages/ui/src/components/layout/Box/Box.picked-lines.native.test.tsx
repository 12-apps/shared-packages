import { act, fireEvent, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, vi } from 'vitest';

import { pickedLineCases } from './__tests__/Box.picked-lines.cases';
import { Box } from './Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Text } from '../../typography/Text/Text.native';
import { RowButton } from '../RowButton/RowButton.native';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const word = <Text testID="word">Pix</Text>;

pickedLineCases({
  name: 'native',
  around: (theme, part, fill) => (
    <UiProvider theme={theme}>
      <Box {...fill} testID="around">{part}</Box>
    </UiProvider>
  ),
  parts: {
    Box: (look) => <Box {...look} testID="part">{word}</Box>,
    RowButton: (look) => <RowButton {...look} aria-label="Pix" onClick={() => undefined} testID="part">{word}</RowButton>,
  },
  // The platform draws the keyboard's ring: React Native has no style for it.
  focused: {},
  pointedGround: () => {
    const row = screen.getByTestId('part');
    fireEvent.mouseDown(row, { button: 0, buttons: 1 });
    act(() => vi.advanceTimersByTime(200));
    const { backgroundColor } = getComputedStyle(row);
    fireEvent.mouseUp(row);
    return backgroundColor;
  },
});
