import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from './Input.native';
import { valueTypeStyle } from './Input.look.native';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';

/** `align`, `weight` and `tabularNums` on the native value: the twin of `input-value-type.test.tsx`. */
describe('Input value type (native)', () => {
  it.each([
    ['start', 'left'],
    ['center', 'center'],
    ['end', 'right'],
  ] as const)('sets the value to the %s side', (align, drawn) => {
    render(<Input dataTestId="f" align={align} />);
    expect(screen.getByTestId('f')).toHaveStyle({ textAlign: drawn });
  });

  it.each(['light', 'medium', 'bold', 'black'] as const)('draws the value in the %s weight', (weight) => {
    render(<Input dataTestId="f" weight={weight} />);
    // jsdom computes `normal` for a weight written inline, so the declaration itself is read.
    expect(screen.getByTestId('f').style.fontWeight).toBe(String(TEXT_WEIGHTS[weight]));
  });

  // The style is asserted and not the element: jsdom drops `font-variant`.
  it('draws every digit the same width with tabularNums', () => {
    expect(valueTypeStyle({ tabularNums: true })).toEqual({ fontVariant: ['tabular-nums'] });
  });

  it('declares none of the three when none is asked for', () => {
    expect(valueTypeStyle({})).toEqual({});
    expect(valueTypeStyle({ tabularNums: false })).toEqual({});
  });

  it('puts none of them on the DOM', () => {
    render(<Input dataTestId="f" align="end" weight="medium" tabularNums />);
    expect(screen.getByTestId('f').outerHTML).not.toMatch(/\s(align|weight|tabularnums)=/i);
  });
});
