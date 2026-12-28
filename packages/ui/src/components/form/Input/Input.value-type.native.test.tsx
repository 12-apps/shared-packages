import { render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Input } from './Input.native';
import type { InputProps } from './Input.types.native';
import { TEXT_WEIGHTS } from '../../typography/Text/Text.metrics';

/**
 * The field as it is written out, styles included: jsdom drops `font-variant`
 * from a mounted element, the static markup keeps it.
 */
const markupOf = (props: Pick<InputProps, 'align' | 'weight' | 'tabularNums'>) =>
  renderToStaticMarkup(<Input dataTestId="f" {...props} />);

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

  it('draws every digit the same width with tabularNums', () => {
    expect(markupOf({ tabularNums: true })).toContain('font-variant:tabular-nums');
  });

  it('declares none of the three when none is asked for', () => {
    expect(markupOf({})).not.toMatch(/text-align|font-weight|font-variant/);
    expect(markupOf({ tabularNums: false })).toBe(markupOf({}));
  });

  it('puts none of them on the DOM', () => {
    render(<Input dataTestId="f" align="end" weight="medium" tabularNums />);
    expect(screen.getByTestId('f').outerHTML).not.toMatch(/\s(align|weight|tabularnums)=/i);
  });
});
