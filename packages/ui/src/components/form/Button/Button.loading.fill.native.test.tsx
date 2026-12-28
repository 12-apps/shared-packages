import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the spinner would join the label's row instead of covering it.
 * The key goes before the component's modules load, which is when their styles are made.
 */
it('lays the loading spinner over the label where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { Button } = await import('./Button.native');
    render(
      <Button dataTestId="save" loading>
        Salvar
      </Button>,
    );
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId('save-loading').parentElement as HTMLElement);
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
