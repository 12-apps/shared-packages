import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet } from 'react-native';
import { expect, it } from 'vitest';

/**
 * React Native 0.86 has no `StyleSheet.absoluteFillObject`, and spreading a
 * missing key is silent: the bar would leave its place behind the label. The
 * key goes before the button's modules load, which is when their styles are made.
 */
it('keeps the progress bar behind the label where React Native has no absoluteFillObject', async () => {
  const original = Object.getOwnPropertyDescriptor(StyleSheet, 'absoluteFillObject');
  Reflect.deleteProperty(StyleSheet, 'absoluteFillObject');
  try {
    expect(Reflect.get(StyleSheet, 'absoluteFillObject')).toBeUndefined();
    const { Button } = await import('./Button.native');
    const { UiProvider } = await import('../../../provider/UiProvider.native');
    render(
      <UiProvider>
        <Button dataTestId="publish" progress={{ fraction: 0.5, label: 'Enviando foto' }}>
          Publicar
        </Button>
      </UiProvider>,
    );
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId('publish-progress-track'));
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  } finally {
    if (original) Object.defineProperty(StyleSheet, 'absoluteFillObject', original);
  }
});
