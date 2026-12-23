/**
 * The native `Table`'s variants and effects (FUT-7904): what each one asks
 * `Box` to paint, read from the props `Box` receives, so every colour is a
 * neutral key from `Table.ink.ts` and none is a literal.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Table } from './Table.native';
import { stripeInk, TABLE_GLOW_COLOR, TABLE_INK, TABLE_PULSE_TINT, TABLE_VARIANT_INK } from './Table.ink';
import { TABLE_GLOW_WIDTH } from './Table.metrics';
import type { TableProps } from './Table.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const boxes = vi.hoisted(() => new Map<string, Record<string, unknown>>());
const everyBox = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('../../layout/Box/Box.native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../layout/Box/Box.native')>();
  const { createElement, forwardRef } = await import('react');
  const Recording = forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
    everyBox.push(props);
    if (typeof props.testID === 'string') boxes.set(props.testID, props);
    return createElement(actual.Box as React.ElementType, { ...props, ref });
  });
  return { ...actual, Box: Recording };
});

beforeEach(() => {
  boxes.clear();
  everyBox.length = 0;
});

/** Whether any Box this test drew was asked for `tint`. */
const someBoxTinted = (tint: unknown): boolean => everyBox.some((props) => props.tint === tint);

type Row = Record<string, unknown>;
const columns: TableProps['columns'] = [{ key: 'name', label: 'Nome' }];
const data: Row[] = [0, 1, 2, 3].map((id) => ({ id, name: `Linha ${id + 1}` }));
const draw = (props: Partial<TableProps> = {}) =>
  render(
    <UiProvider>
      <Table emptyText="Nada aqui" columns={columns} data={data} {...props} />
    </UiProvider>,
  );
const box = (testID: string) => boxes.get(testID) ?? {};

describe('native Table, variants', () => {
  it('stripes the even rows with the neutral hover by default', () => {
    draw({ variant: 'striped' });
    expect(box('table-row-0').bg).toBe(TABLE_INK.rowBg);
    expect(box('table-row-1').bg).toBe('hover');
    expect(box('table-row-3').bg).toBe('hover');
    expect(box('table-row-2').tint).toBeUndefined();
  });

  it('stripes with a tint of stripeColor, and a selected row keeps its fill', () => {
    draw({ variant: 'striped', stripeColor: 'primary', selectable: true, selectedRows: [3] });
    expect(box('table-row-1').tint).toEqual(stripeInk('primary').tint);
    expect(box('table-row-3').bg).toBe(TABLE_INK.selectedRowBg);
    expect(box('table-row-3').tint).toBeUndefined();
  });

  it('draws no stripe on the default variant', () => {
    draw({ stripeColor: 'primary' });
    expect(box('table-row-1').bg).toBe(TABLE_INK.rowBg);
    expect(box('table-row-1').tint).toBeUndefined();
    expect(box('table-surface').bordered).toBe(false);
  });

  it.each(['glass', 'gradient', 'minimal'] as const)('paints %s from its ink', (variant) => {
    draw({ variant });
    const ink = TABLE_VARIANT_INK[variant];
    expect(box('table-surface')).toMatchObject({ bordered: ink.framed });
    expect(box('table-surface').tint).toEqual(ink.surfaceTint);
    expect(box('table-header').bg).toBe(ink.headerBg);
    expect(box('table-header').tint).toEqual(ink.headerTint);
  });

  it('frames glass and gradient, and washes gradient with the accent', () => {
    expect(TABLE_VARIANT_INK.glass.framed).toBe(true);
    expect(TABLE_VARIANT_INK.gradient).toMatchObject({ framed: true, surfaceTint: { color: 'primary' } });
    expect(TABLE_VARIANT_INK.minimal.framed).toBe(false);
  });
});

describe('native Table, effects', () => {
  it('rings the table in the accent with glow', () => {
    draw({ glow: true });
    expect(box('table-surface').outline).toEqual({ width: TABLE_GLOW_WIDTH, color: TABLE_GLOW_COLOR });
  });

  it('draws no ring and no wash by default', () => {
    draw();
    expect(box('table-surface').outline).toBeUndefined();
    expect(screen.queryAllByTestId('table-pulse')).toHaveLength(0);
    expect(someBoxTinted(TABLE_PULSE_TINT)).toBe(false);
  });

  it('lays a wash over the table with pulse, which takes no touch', () => {
    draw({ pulse: true });
    expect(screen.getByTestId('table-pulse')).toBeTruthy();
    expect(screen.getByTestId('table-pulse')).toHaveStyle({ pointerEvents: 'none' });
    expect(someBoxTinted(TABLE_PULSE_TINT)).toBe(true);
  });
});
