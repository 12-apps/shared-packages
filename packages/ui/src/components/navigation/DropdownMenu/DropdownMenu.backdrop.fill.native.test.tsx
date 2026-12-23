import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the backdrop would have no size, so a press outside would not close the menu.
 * The key goes before the component's modules load, which is when their styles are made.
 */
it('covers the screen with the menu backdrop where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { DropdownMenu } = await import('./DropdownMenu.native');
    const { Button } = await import('../../form/Button/Button.native');
    render(
      <DropdownMenu
        dataTestId="row"
        items={[{ id: 'rename', label: 'Renomear' }]}
        trigger={<Button aria-label="Mais">⋮</Button>}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    await screen.findByRole('menu');
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId(/-backdrop$/));
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
