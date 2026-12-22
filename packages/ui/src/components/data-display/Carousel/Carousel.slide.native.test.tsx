/**
 * React Native 0.86 dropped `StyleSheet.absoluteFillObject`; react-native-web
 * keeps it, so a slide that reads it is placed here and nowhere on a phone.
 * This file takes the name away before the slides' module loads.
 */
import { act, render, screen } from '@testing-library/react';
import { StyleSheet } from 'react-native';
import { expect, it, vi } from 'vitest';

import { Carousel } from './index.native';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  Reflect.deleteProperty(actual.StyleSheet, 'absoluteFillObject');
  return actual;
});

it('stacks every slide over the whole track without absoluteFillObject', async () => {
  const items = ['a', 'b'].map((id) => ({ id, content: null, image: `https://x.test/${id}.jpg`, alt: `Foto ${id}` }));
  render(<Carousel items={items} copy={PT_BR_CAROUSEL_COPY} />);
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});

  expect(StyleSheet).not.toHaveProperty('absoluteFillObject');
  for (const index of items.keys()) {
    const { position, top, right, bottom, left } = getComputedStyle(screen.getByTestId(`carousel-slide-${index}`));
    expect({ position, top, right, bottom, left }).toEqual({ position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' });
  }
});
