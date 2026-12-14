/**
 * `tapFloor` on the native Chip: the press area (`hitSlop`) reaches 40px only
 * when asked, and only for a chip that acts. An unset flag leaves it at the pill.
 */
import { render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Chip } from '../Chip.native';
import { CHIP_SIZES, CHIP_TAP_FLOOR_PX } from '../Chip.metrics';

const pressed: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressed.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

afterEach(() => {
  pressed.length = 0;
});

const slopOf = (testID: string): unknown => pressed.filter((props) => props.testID === testID).at(-1)?.hitSlop;

describe('Chip tapFloor (native)', () => {
  it('reaches 40px through the press area of an acting small chip', () => {
    render(<Chip label="Comparar planos" size="sm" tapFloor onClick={() => undefined} testID="floored" />);
    expect(slopOf('floored')).toBe((CHIP_TAP_FLOOR_PX - CHIP_SIZES.small.height) / 2);
  });

  it('adds no press area to an acting chip that does not ask for it', () => {
    render(<Chip label="Ação" size="sm" onClick={() => undefined} testID="plain" />);
    expect(slopOf('plain')).toBeUndefined();
  });

  it('adds none to a chip that does not act, even when asked', () => {
    render(<Chip label="Rótulo" size="sm" tapFloor testID="still" />);
    expect(slopOf('still')).toBeUndefined();
  });
});
