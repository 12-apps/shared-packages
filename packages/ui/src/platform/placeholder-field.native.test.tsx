/**
 * React Native 0.86 dropped `StyleSheet.absoluteFillObject`; react-native-web
 * keeps it, so drawn words that read it lie over the field here and stand
 * beside it on a phone. This file takes the name away before the module loads.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet, type TextInput } from 'react-native';
import { expect, it, vi } from 'vitest';

import { PlaceholderField } from './placeholder-field.native';

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  Reflect.deleteProperty(actual.StyleSheet, 'absoluteFillObject');
  return actual;
});

it('draws the placeholder over the field without absoluteFillObject', () => {
  render(<PlaceholderField fieldRef={React.createRef<TextInput>()} placeholder="Buscar" placeholderInk="#555555" style={{}} />);

  expect(StyleSheet).not.toHaveProperty('absoluteFillObject');
  const { position, top, right, bottom, left, justifyContent } = getComputedStyle(screen.getByText('Buscar').parentElement!);
  expect({ position, top, right, bottom, left, justifyContent }).toEqual({
    position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px', justifyContent: 'center',
  });
});
