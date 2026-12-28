/**
 * React Native 0.86 dropped `StyleSheet.absoluteFillObject`; react-native-web
 * keeps it, so a spinner that reads it is centred here and pushes the photo on
 * a phone. This file takes the name away before the photo's module loads.
 */
import { act, render, screen } from '@testing-library/react';
import { StyleSheet } from 'react-native';
import { expect, it, vi } from 'vitest';

import { Lightbox } from './index.native';
import { PT_BR_LIGHTBOX_COPY } from '../../../pt-BR';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  Reflect.deleteProperty(actual.StyleSheet, 'absoluteFillObject');
  return actual;
});

it('lays the spinner over the photo without absoluteFillObject', async () => {
  render(<Lightbox isOpen onClose={() => {}} items={[{ src: 'https://x.test/a.jpg', alt: 'Foto a' }]} copy={PT_BR_LIGHTBOX_COPY} />);
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});

  expect(StyleSheet).not.toHaveProperty('absoluteFillObject');
  const { position, top, right, bottom, left, alignItems, justifyContent } = getComputedStyle(
    screen.getByTestId('lightbox-loading').parentElement!,
  );
  expect({ position, top, right, bottom, left, alignItems, justifyContent }).toEqual({
    position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', alignItems: 'center', justifyContent: 'center',
  });
});
