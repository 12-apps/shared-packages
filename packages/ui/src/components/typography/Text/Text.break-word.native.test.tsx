import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { expect, it } from 'vitest';

import { Text } from './Text.native';

/** `wrapAnywhere="break-word"` on native (FUT-9412): React Native already breaks only the word that does not fit. */
it('is accepted, draws the text as without it and stays off the element', () => {
  render(<><Text testID="name" wrapAnywhere="break-word">Supercalifragilistico</Text><Text testID="plain">Supercalifragilistico</Text></>);
  const name = screen.getByTestId('name');
  const plain = screen.getByTestId('plain');
  expect(name.textContent).toBe('Supercalifragilistico');
  expect(name).not.toHaveAttribute('wrapanywhere');
  expect([name.className, name.getAttribute('style')]).toEqual([plain.className, plain.getAttribute('style')]);
});
