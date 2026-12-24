/** What the native notice makes react-native-web say: it warns once per message, so this file draws nothing else. */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it, vi } from 'vitest';

import { Popover } from './index.native';
import { anchorAt } from '../../../platform/__tests__/laid-out';
import { Text } from '../../typography/Text/Text.native';

it('draws a notice with no warning, and it still takes no touch', () => {
  const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  render(<Popover nonModal open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>);
  expect(getComputedStyle(screen.getByTestId('popover-content')).pointerEvents).toBe('none');
  expect(warned.mock.calls).toEqual([]);
  warned.mockRestore();
});
