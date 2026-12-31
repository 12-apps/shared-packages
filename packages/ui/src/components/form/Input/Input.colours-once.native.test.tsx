/** The native twin of `__tests__/input-colours-once.test.tsx`: a repeated render calculates no ratio (FUT-8240). */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Input } from './Input.native';
import type { InputVariant } from './Input.base';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';

const made = vi.hoisted(() => ({ ratios: 0 }));

vi.mock('../../../tokens/color', async (original) => {
  const real = await original<typeof import('../../../tokens/color')>();
  const counted = <A extends unknown[]>(ratio: (...pair: A) => number) => (...pair: A): number => {
    made.ratios += 1;
    return ratio(...pair);
  };
  return { ...real, getContrastRatio: counted(real.getContrastRatio), ratioOf: counted(real.ratioOf) };
});

const enter = () => fireEvent.focusIn(screen.getByTestId('field'));
const VARIANTS: InputVariant[] = ['outlined', 'filled', 'glass', 'gradient'];

describe.each([['on the page', undefined], ['on a filled Box', 'primary']] as const)('%s', (_where, bg) => {
  it.each(VARIANTS.flatMap((variant) => [false, true].map((error) => ({ variant, error }))))('a focused $variant field, error $error, calculates its colours once', ({ variant, error }) => {
    const theme = createUiTheme({ mode: 'light', palette: { primary: '#90caf9' } });
    const show = (placeholder: string) => (
      <UiProvider theme={theme}>
        <Box bg={bg}><Input label="Street" placeholder={placeholder} variant={variant} error={error} testID="field" /></Box>
      </UiProvider>
    );
    made.ratios = 0;
    const { rerender } = render(show('Elm'));
    enter();
    expect(made.ratios).toBeGreaterThan(0);
    made.ratios = 0;
    rerender(show('Oak'));
    expect(made.ratios).toBe(0);
  });
});
