import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Text } from './Text.native';

/** What each `Text` hands to React Native's own: the browser's element shows no unknown prop. */
const handed = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  return {
    ...actual,
    Text: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      handed.push(props);
      return createElement(actual.Text as React.ElementType, { ...props, ref });
    }),
  };
});

describe("Text (native): the web's tag", () => {
  it('stops at the component, so React Native is never handed it', () => {
    render(<Text as="p" testID="tagged">a</Text>);
    expect(screen.getByTestId('tagged').textContent).toBe('a');
    expect(handed).toHaveLength(1);
    expect(handed[0]).not.toHaveProperty('as');
  });
});
