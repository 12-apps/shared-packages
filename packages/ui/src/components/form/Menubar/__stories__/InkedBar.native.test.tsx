/** The stories' bar on a device: whatever the controls pick, the logo has the ink of the bar's own labels. */
import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';

import { InkedBar, useBarInk } from './InkedBar';
import { UiProvider } from '../../../../provider/index.native';
import { COLOR_VALUES } from '../../../../tokens/scales';
import { createUiTheme } from '../../../../tokens/theme';
import type { MenubarProps } from '../Menubar.types';

afterEach(cleanup);

const Logo = (): React.JSX.Element => <Text style={{ color: useBarInk() }}>Logo</Text>;

const inks = (bar: Partial<MenubarProps>, mode: 'light' | 'dark'): { logo: string; label: string } => {
  render(
    <UiProvider theme={createUiTheme({ mode })}>
      <InkedBar ariaLabel="Main" items={[{ id: 'help', label: 'Help' }]} logo={<Logo />} {...bar} />
    </UiProvider>,
  );
  const colorOf = (node: HTMLElement): string => window.getComputedStyle(node).color;
  const button = screen.getByRole('button', { name: 'Help' });
  return { logo: colorOf(screen.getByText('Logo')), label: colorOf(within(button).getByText('Help')) };
};

const FILLED: Array<Partial<MenubarProps>> = [
  { variant: 'default' },
  { variant: 'elevated' },
  { variant: 'minimal' },
  { variant: 'bordered' },
  { variant: 'gradient' },
  { variant: 'gradient', gradient: true },
];
const cases = FILLED.flatMap((bar) => COLOR_VALUES.map((color) => ({ ...bar, color })));

describe('InkedBar (native)', () => {
  it.each(cases)('gives the logo the ink of the label on %o', (bar) => {
    for (const mode of ['light', 'dark'] as const) {
      const { logo, label } = inks(bar, mode);
      expect(logo, mode).not.toBe('');
      expect(logo, mode).toBe(label);
      cleanup();
    }
  });
});
