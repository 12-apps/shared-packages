import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { Text } from './Text.native';

/** `transition="none"` on the native `Text` (FUT-8509): React Native fades nothing. */
it('is accepted, never forwarded, and changes nothing', () => {
  render(<><Text testID="set" transition="none">12:30</Text><Text testID="unset">12:30</Text></>);
  const set = screen.getByTestId('set');
  expect(set).not.toHaveAttribute('transition');
  expect(set.getAttribute('style')).toBe(screen.getByTestId('unset').getAttribute('style'));
  expect(set.className).toBe(screen.getByTestId('unset').className);
});
