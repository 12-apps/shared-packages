import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the layer would take its place in the column and the toasts would be cut.
 * The key goes before the component's modules load, which is when their styles are made.
 */
it('fills the view with the toast layer where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { ToastHost } = await import('./ToastHost.native');
    render(<ToastHost position="top-right" testID="host" />);
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId('host').parentElement as HTMLElement);
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
