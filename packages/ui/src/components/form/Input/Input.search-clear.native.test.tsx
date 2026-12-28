/**
 * NO BROWSER × ON THE NATIVE RENDERER (FUT-9251).
 *
 * The web renderer's `type="search"` field gets the browser's clear ×, which
 * read 3.7:1 on the dark field until it took the theme's `color-scheme`. The
 * native renderer draws none: React Native's TextInput shows a clear button
 * only for a `clearButtonMode` this field never sets, and on the web
 * react-native-web turns `inputMode="search"` into `type="search"` while its
 * own reset hides the browser's ×. Should either change, a × with no theme
 * would come back on this renderer, so both are held here. react-native-web
 * drops `clearButtonMode` before the DOM, so the first is read from the props
 * the field hands TextInput, never from the rendered input.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import { UiProvider } from '../../../provider/UiProvider.native';

/** Every rule in the document, as text: react-native-web inserts its reset through the CSSOM, not a style text. */
const textInput = vi.fn<(props: Record<string, unknown>) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const TextInput = React.forwardRef<unknown, Record<string, unknown>>(function TextInput(props, ref) {
    textInput(props);
    return React.createElement(actual.TextInput as React.ElementType, { ...props, ref });
  });
  return { ...actual, TextInput };
});

beforeEach(() => {
  textInput.mockClear();
});

const cssOf = (): string =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText))
    .join('\n');

describe('Input (native): the search field draws no browser ×', () => {
  it('renders a search input with no clear button of its own', () => {
    render(
      <UiProvider>
        <Input label="Buscar unidade" testID="busca" type="search" defaultValue="Centro" />
      </UiProvider>,
    );
    expect(screen.getByTestId('busca')).toHaveAttribute('type', 'search');
    const props = textInput.mock.lastCall?.[0];
    expect(props).toMatchObject({ inputMode: 'search' });
    expect(props?.clearButtonMode ?? 'never').toBe('never');
  });

  it('keeps the browser × hidden by the renderer reset', () => {
    render(
      <UiProvider>
        <Input label="Buscar unidade" testID="busca" type="search" defaultValue="Centro" />
      </UiProvider>,
    );
    expect(cssOf()).toMatch(/input::-webkit-search-cancel-button[^{]*\{\s*display:\s*none/);
  });
});
