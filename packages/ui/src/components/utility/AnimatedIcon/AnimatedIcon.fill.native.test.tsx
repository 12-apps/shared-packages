/**
 * React Native 0.86 dropped `StyleSheet.absoluteFillObject`; react-native-web
 * keeps it, so a ring that reads it is placed here and nowhere on a phone.
 * This file takes the name away before the icon's module loads.
 */
import { act, render, screen } from '@testing-library/react';
import { StyleSheet, Text } from 'react-native';
import { expect, it, vi } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon.native';
import { UiProvider } from '../../../provider/UiProvider.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  Reflect.deleteProperty(actual.StyleSheet, 'absoluteFillObject');
  return actual;
});

it('fills its box with the ring without absoluteFillObject', async () => {
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <AnimatedIcon testID="icon" aria-label="Estrela">
        <Text>★</Text>
      </AnimatedIcon>
    </UiProvider>,
  );
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});

  expect(StyleSheet).not.toHaveProperty('absoluteFillObject');
  const ring = screen.getByTestId('icon').firstElementChild as HTMLElement;
  const { position, top, right, bottom, left } = getComputedStyle(ring);
  expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
});
