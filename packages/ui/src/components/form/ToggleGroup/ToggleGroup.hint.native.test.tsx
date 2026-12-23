import { render } from '@testing-library/react';
import * as React from 'react';
import type { PressableProps } from 'react-native';
import { expect, it, vi } from 'vitest';

import { ToggleGroup } from './ToggleGroup.native';

const pressable = vi.hoisted(() => vi.fn<(props: PressableProps) => null>(() => null));

// react-native-web drops `accessibilityHint`, so the hint is read where a device takes it: the Pressable's props.
vi.mock('react-native', async (original) => ({
  ...(await original<typeof import('react-native')>()),
  Pressable: pressable,
}));

it('hands the description to each option, which is what a device speaks', () => {
  const options = [
    { value: 'unit', label: 'Por unidade' },
    { value: 'kg', label: 'Por kg' },
  ];
  render(<ToggleGroup value="unit" options={options} accessibilityHint="Escolha como vender" />);
  expect(pressable.mock.calls.map(([props]) => props.accessibilityHint)).toEqual(['Escolha como vender', 'Escolha como vender']);
});
