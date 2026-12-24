/**
 * QUIET BUTTONS ON A PAGE WASH (FUT-8028): `bg="selected"` or a tint lies between the page and the label, so the label
 * is calculated on what shows there. A brand far from the default one is what the page's own calculation fell short on.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import type { BoxBaseProps } from '../../../layout/Box/Box.base';

interface Parts {
  Button: React.ComponentType<{ variant: 'outline' | 'ghost'; color: 'primary'; dataTestId: string; children: React.ReactNode }>;
  Box: React.ComponentType<Pick<BoxBaseProps, 'bg' | 'tint'> & { dataTestId: string; children: React.ReactNode }>;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
}

const BRANDS: [string, UiThemeOptions][] = [
  ['a pale brand, light', { palette: { primary: '#93C5FD' } }],
  ['a deep brand, dark', { mode: 'dark', palette: { primary: '#1E3A8A' } }],
];
const WASHES: [string, Pick<BoxBaseProps, 'bg' | 'tint'>][] = [
  ['the selected row', { bg: 'selected' }],
  ['a hovered row', { bg: 'hover' }],
  ...(['primary', 'success', 'warning', 'danger', 'text'] as const).map((color): [string, Pick<BoxBaseProps, 'bg' | 'tint'>] => [`a tint of ${color}`, { tint: { color, alpha: 0.3 } }]),
];

export const quietButtonsOnAWash = ({ Button, Box, Provider }: Parts): void => {
  afterEach(cleanup);

  /** The colour of the label and of the line, and the wash as it shows on the page. */
  const drawn = (ui: UiTheme, wash: Pick<BoxBaseProps, 'bg' | 'tint'> | undefined, variant: 'outline' | 'ghost') => {
    const button = <Button variant={variant} color="primary" dataTestId="button">Clear</Button>;
    render(<Provider theme={ui}>{wash ? <Box {...wash} dataTestId="wash">{button}</Box> : button}</Provider>);
    const page = ui.palette.background.default;
    return {
      ground: wash ? inkOn(getComputedStyle(screen.getByTestId('wash')).backgroundColor, page) : page,
      label: getComputedStyle(screen.getByText('Clear')).color,
      line: getComputedStyle(screen.getByTestId('button')).borderTopColor,
    };
  };

  describe.each(BRANDS)('%s', (_brand, options) => {
    const ui = createUiTheme(options);

    describe.each(WASHES)('on %s', (_wash, wash) => {
      it.each(['outline', 'ghost'] as const)('reads the label of %s', (variant) => {
        const { label, ground } = drawn(ui, wash, variant);
        expect(exactSeen(label, ground)).toBeGreaterThanOrEqual(ui.contrast.text);
      });

      it('keeps the line of outline at the number for marks', () => {
        const { line, ground } = drawn(ui, wash, 'outline');
        expect(exactSeen(line, ground)).toBeGreaterThanOrEqual(ui.contrast.nonText);
      });
    });
  });

  it('leaves a label that reads on the wash as it is on the page', () => {
    const ui = createUiTheme({ palette: { primary: '#1E3A8A' } });
    const { label } = drawn(ui, undefined, 'outline');
    cleanup();
    expect(drawn(ui, { bg: 'hover' }, 'outline').label).toBe(label);
  });

  it('is as on the page again on a paper inside the wash', () => {
    const ui = createUiTheme({ palette: { primary: '#93C5FD' } });
    const { label } = drawn(ui, undefined, 'outline');
    cleanup();
    const button = <Button variant="outline" color="primary" dataTestId="button">Clear</Button>;
    render(<Provider theme={ui}><Box bg="selected" dataTestId="wash"><Box bg="paper" dataTestId="paper">{button}</Box></Box></Provider>);
    expect(getComputedStyle(screen.getByText('Clear')).color).toBe(label);
  });
};
