/** A field's colours are calculated once for a theme: a repeated render, and a second field, calculate none (FUT-8240). */
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from '../../../layout/Box';
import { Input } from '../Input';
import type { InputProps } from '../Input.types';

const made = vi.hoisted(() => ({ answers: 0, ratios: 0 }));

vi.mock('../../../../tokens/remember', async (original) => {
  const real = await original<typeof import('../../../../tokens/remember')>();
  return {
    remember: <T,>(most: number) => {
      const kept = real.remember<T>(most);
      return (key: string, calculate: () => T, owner?: object): T =>
        kept(key, () => {
          made.answers += 1;
          return calculate();
        }, owner);
    },
  };
});

vi.mock('../../../../tokens/color', async (original) => {
  const real = await original<typeof import('../../../../tokens/color')>();
  /** The two ways a ratio is read: of two colours, and of two luminances (`hold-contrast`). */
  const counted = <A extends unknown[]>(ratio: (...pair: A) => number) => (...pair: A): number => {
    made.ratios += 1;
    return ratio(...pair);
  };
  return { ...real, getContrastRatio: counted(real.getContrastRatio), ratioOf: counted(real.ratioOf) };
});

const FIELDS: [string, Partial<InputProps>][] = [
  ['a plain field', {}],
  ['a floating field', { floating: true }],
  ['a filled field', { variant: 'filled' }],
  ['a glass field', { variant: 'glass' }],
  ['a gradient field', { variant: 'gradient' }],
  ['a field in error', { error: true, helperText: 'Required' }],
];

describe.each([['on the page', false], ['on a filled Box', true]] as const)('%s', (_where, filled) => {
  it.each(FIELDS)('%s calculates its colours once', (_name, props) => {
    const theme = createTheme({ palette: { primary: { main: '#90caf9' } } });
    const show = (...labels: string[]) => {
      const fields = labels.map((label) => <Input key={label} label={label} placeholder={labels.join()} {...props} />);
      return <ThemeProvider theme={theme}>{filled ? <Box bg="primary">{fields}</Box> : fields}</ThemeProvider>;
    };
    Object.assign(made, { answers: 0, ratios: 0 });
    const { rerender } = render(show('Street'));
    expect(made.answers).toBeGreaterThan(0);
    Object.assign(made, { answers: 0, ratios: 0 });
    rerender(show('Street', 'City'));
    expect(made).toEqual({ answers: 0, ratios: 0 });
  });
});
