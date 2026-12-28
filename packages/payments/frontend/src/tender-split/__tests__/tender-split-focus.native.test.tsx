import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit } from '../index.native';

const asked = vi.hoisted(() => ({ autoFocus: [] as unknown[] }));

vi.mock('@12-apps/ui/form/Input', async (original) => {
  const { Input } = await original<typeof import('@12-apps/ui/form/Input')>();
  return {
    Input: (props: Parameters<typeof Input>[0]) => {
      asked.autoFocus.push(props.autoFocus);
      return <Input {...props} />;
    },
  };
});

afterEach(cleanup);

/**
 * iOS reads `autoFocus` when the field reaches the window, after every render
 * of the tap, so an amount that asked for the focus and then took it back in
 * the same tap gets none. This DOM focuses at the mount and cannot show it.
 */
it('keeps asking for the focus on the amount just picked', () => {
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
  expect(asked.autoFocus.length).toBeGreaterThan(1);
  expect(new Set(asked.autoFocus)).toEqual(new Set([true]));
});
