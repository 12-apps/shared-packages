/** The halo of a `glow` field and the bar of a `pulse` one reach under the label drawn above, and the label reads there too (FUT-8240). */
import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { Input } from './Input.native';
import { INPUT_GLOW, INPUT_PULSE } from './Input.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { solveBrandPalette } from '../../../tokens/brand-palette.whole';
import { alpha, recomposeColor } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { paintedOver, rgbaValues } from '../../../tokens/hold-contrast';
import { roleHalo } from '../../../tokens/role-paint';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { Box } from '../../layout/Box/Box.native';
import { Select } from '../Select/Select.native';
import { SELECT_GLOW } from '../Select/Select.metrics';

const BRANDS = [['#1E9E4A', '#3A3A3A'], ['#1B263B', '#0F766E'], ['#1565C0', '#EEEEEE'], ['#000000', '#FFFFFF']] as const;
const themeOf = (mode: 'light' | 'dark', [primary, secondary]: (typeof BRANDS)[number]) =>
  createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, secondary, mode, contrast: { text: 4.5 } }) });

const CASES = (['light', 'dark'] as const).flatMap((mode) => BRANDS.flatMap((brand) => (['paper', 'primary'] as const).map((bg) => ({ mode, brand, bg }))));

describe.each(CASES)('the label of a native field with an effect, $mode $brand on $bg', ({ mode, brand, bg }) => {
  const theme = themeOf(mode, brand);
  const ground = bg === 'paper' ? theme.palette.background.paper : theme.palette.primary.main;
  const label = () => getComputedStyle(screen.getByText('Street')).color;
  const show = (field: React.ReactElement) => render(<UiProvider theme={theme}><Box bg={bg}>{field}</Box></UiProvider>);
  const haloAt = (strength: number) => roleHalo(theme.palette.primary, strength / 2);
  const bar = alpha(theme.palette.primary.main, INPUT_PULSE.opacity);
  /** The bare fill where the halo ends: a screen takes a whole level off each channel there. */
  const faint = recomposeColor({ type: 'rgb', values: rgbaValues(ground).slice(0, 3).map((level) => Math.max(0, level - 1)) });
  const reads = (paint: string) => {
    for (const under of [ground, ...(paint === bar ? [] : [faint]), ...paintedOver([paint], [ground])]) expect(exactSeen(label(), under)).toBeGreaterThanOrEqual(resolveContrast(theme.contrast).text);
  };

  it.each([['neutral', {}], ['error', { error: true }], ['warning', { tone: 'warning' as const }]])('reads at rest and with the focus, %s', (_name, tone) => {
    show(<Input label="Street" variant="glass" glow testID="field" {...tone} />);
    reads(haloAt(INPUT_GLOW.rest.alpha));
    fireEvent.focusIn(screen.getByTestId('field'));
    reads(haloAt(INPUT_GLOW.focused.alpha));
  });

  it.each(['rest', 'focus'])('reads over the bar of a pulse, %s', (state) => {
    show(<Input label="Street" pulse testID="field" />);
    if (state === 'focus') fireEvent.focusIn(screen.getByTestId('field'));
    reads(bar);
  });

  it.each([['glow', haloAt(SELECT_GLOW.rest.alpha)], ['pulse', bar]])('reads over the %s of a Select', (effect, paint) => {
    show(<Select label="Street" variant="glass" {...{ [effect]: true }} options={[{ value: 'a', label: 'A' }]} />);
    reads(paint);
  });
});
