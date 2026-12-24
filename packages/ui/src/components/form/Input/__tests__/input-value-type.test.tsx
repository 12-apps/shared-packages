/**
 * HOW THE VALUE IS SET (FUT-7240).
 *
 * `align`, `weight` and `tabularNums` are `Text`'s own props, under the same
 * names and values, on the typed value. Left out, the field declares none of
 * the three, so a field that never named them draws as it always has.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TEXT_WEIGHTS } from '../../../typography/Text/Text.metrics';
import { Input } from '../Input';
import { Input as OutlinedInput } from '../outlined';

const rootOf = (testId: string) => screen.getByTestId(testId).closest('.MuiFormControl-root') as HTMLElement;

/** The rules the field's own class puts on the `<input>` inside it, as one string. */
const valueCssOf = (testId: string): string => {
  const own = Array.from(rootOf(testId).classList).find((name) => name.startsWith('css-')) ?? 'no-class';
  return Array.from(document.querySelectorAll('style'))
    .map((el) => el.textContent ?? '')
    .join('\n')
    .split('}')
    .filter((rule) => rule.includes(own) && rule.includes('.MuiInputBase-input'))
    .join('\n');
};

describe.each([
  ['generic', Input],
  ['outlined', OutlinedInput],
] as const)('Input value type (%s entry)', (_name, Field) => {
  it.each(['start', 'center', 'end'] as const)('sets the value to the %s side', (align) => {
    render(<Field data-testid="f" align={align} />);
    expect(valueCssOf('f')).toContain(`text-align:${align}`);
  });

  it.each(['light', 'medium', 'bold', 'black'] as const)('draws the value in the %s weight', (weight) => {
    render(<Field data-testid="f" weight={weight} />);
    expect(valueCssOf('f')).toContain(`font-weight:${TEXT_WEIGHTS[weight]}`);
  });

  it('draws every digit the same width with tabularNums', () => {
    render(<Field data-testid="f" tabularNums />);
    expect(valueCssOf('f')).toContain('font-variant-numeric:tabular-nums');
  });

  it('declares none of the three when none is asked for', () => {
    render(<Field data-testid="f" tabularNums={false} />);
    expect(valueCssOf('f')).not.toMatch(/text-align|font-weight|font-variant-numeric/);
  });

  it('puts none of them on the DOM', () => {
    render(<Field data-testid="f" align="end" weight="medium" tabularNums />);
    expect(rootOf('f').outerHTML).not.toMatch(/\s(align|weight|tabularnums)=/i);
  });
});
