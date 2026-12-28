import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it, vi } from 'vitest';

import { Text } from './Text.native';

const handed = vi.hoisted(() => [] as string[][]);

/** React Native's `Text`, telling which props it was handed: react-native-web drops an unknown one in silence, a device does not. */
vi.mock('react-native', async (load) => {
  const native = await load<typeof import('react-native')>();
  const Told = React.forwardRef<React.ComponentRef<typeof native.Text>, React.ComponentProps<typeof native.Text>>((props, ref) => {
    handed.push(Object.keys(props));
    return <native.Text ref={ref} {...props} />;
  });
  Told.displayName = 'Told';
  return { ...native, Text: Told };
});

/** `transition="none"` on the native `Text` (FUT-8509): React Native fades nothing. */
it('is accepted, never forwarded, and changes nothing', () => {
  render(<><Text testID="set" transition="none">12:30</Text><Text testID="unset">12:30</Text></>);
  const set = screen.getByTestId('set');
  expect(handed).toHaveLength(2);
  expect(handed[0]).toEqual(handed[1]);
  expect(set.getAttribute('style')).toBe(screen.getByTestId('unset').getAttribute('style'));
  expect(set.className).toBe(screen.getByTestId('unset').className);
});
