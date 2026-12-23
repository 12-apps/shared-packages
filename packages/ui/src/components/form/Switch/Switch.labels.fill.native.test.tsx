import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the two words would push the thumb along the track.
 * The key goes before the component's modules load, which is when their styles are made.
 */
it('lays the track labels over the track where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { Switch } = await import('./Switch.native');
    render(<Switch variant="label" label="Aberto" onText="ON" offText="OFF" />);
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByText('ON').parentElement as HTMLElement);
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
