import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit } from '../index.native';

const drawn = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { createElement, forwardRef } = await import('react');
  const Real = actual.Pressable as ComponentType<Record<string, unknown>>;
  const Pressable = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    drawn(props);
    return createElement(Real, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(cleanup);

/**
 * On iOS a `Pressable` is one VoiceOver element unless told otherwise, and
 * the field inside it could not be reached. react-native-web drops the prop
 * without a trace, so this reads what each pressable was given.
 */
it('leaves the amount inside its tap target its own accessibility element', () => {
  render(
    <TenderSplit
      tenders={[{ id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true }]}
      totalCents={10000}
      copy={PT_BR_TENDER_SPLIT_COPY}
      locale="pt-BR"
      currency="BRL"
      onConfirm={() => undefined}
    />,
  );
  fireEvent.click(screen.getByTestId('tender-split-option-CASH'));
  const targets = drawn.mock.calls.map(([props]) => props).filter((props) => props.role === 'presentation');
  expect(targets.length).toBeGreaterThan(0);
  expect(targets.filter((props) => props.accessible !== false)).toEqual([]);
  expect(screen.getByTestId('tender-split-picked-CASH-amount').closest('[role="presentation"]')).not.toBeNull();
});
