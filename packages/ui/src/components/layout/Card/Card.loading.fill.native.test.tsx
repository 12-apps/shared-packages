import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet, Text } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the spinner would stand above the card's content, not over it.
 * The key goes before the component's modules load, which is when their styles are made.
 */
it('lays the loading spinner over the card where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { Card } = await import('./Card.native');
    render(
      <Card dataTestId="order" loading>
        <Text>Pedido 12</Text>
      </Card>,
    );
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId('order-loading'));
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
