/**
 * One tap floor (FUT-8990), on native: the close button's `hitSlop` is what
 * `tapReach` gives its 20dp glyph, never a 10 of its own. The floor is moved to
 * 52 here, so a close button that went back to `hitSlop={10}` fails.
 */
import { render } from '@testing-library/react';
import * as React from 'react';
import type { PressableProps, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { TAB_CLOSE } from './Tabs.metrics';
import { Tabs } from './Tabs.native';

/** What each `Pressable` was last given: react-native-web drops `hitSlop` from the DOM. */
const pressables = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('../../../platform/tap-reach', () => ({
  TAP_FLOOR_PX: 52,
  tapReach: (size: number): number => Math.max(0, Math.ceil((52 - size) / 2)),
}));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    const name = props.testID ?? props['aria-label'];
    if (name) pressables.set(name, props as Record<string, unknown>);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, Pressable };
});

describe('Tabs (native): the close button follows the shared tap floor', () => {
  it('reaches out from its glyph to the floor on every side', () => {
    render(
      <Tabs
        closeTabLabel="Fechar"
        value="a"
        onChange={() => {}}
        items={[{ id: 'a', label: 'Itens', content: null, closable: true }]}
        dataTestId="strip"
      />,
    );
    const hitSlop = (pressables.get('Fechar') as PressableProps).hitSlop;
    expect(hitSlop).toBe(16);
    expect(TAB_CLOSE.size + 2 * Number(hitSlop)).toBe(52);
  });
});
