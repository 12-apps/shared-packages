import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Progress } from './Progress';
import { progressPaint } from './Progress.paint';

const theme = createTheme();
const themed = (ui: React.ReactElement, spacing = 8): React.ReactElement => (
  <ThemeProvider theme={createTheme({ spacing })}>{ui}</ThemeProvider>
);
const circles = (container: HTMLElement): Element[] => Array.from(container.querySelectorAll('circle'));

/** A small dial another element names (FUT-7262). */
describe('Progress as a dial (web)', () => {
  it('writes the colour of the arc as its stroke, after the track', () => {
    const { container, rerender } = render(themed(<Progress variant="circular" value={40} color="info" track />));
    expect(circles(container).map((one) => one.getAttribute('stroke'))).toEqual([
      theme.palette.divider,
      theme.palette.info.main,
    ]);
    rerender(themed(<Progress variant="circular" value={40} color="warning" track />));
    // MUI's own orange makes 2.9 over the tint of the track: a darker step tells how far the arc got.
    expect(circles(container)[1]).toHaveAttribute('stroke', progressPaint(theme, theme.palette.warning).fill);
  });

  it('writes it with no track too', () => {
    const { container } = render(themed(<Progress variant="circular" value={40} color="success" />));
    expect(circles(container)[0]).toHaveAttribute('stroke', theme.palette.success.main);
  });

  it.each([
    [3, 8, '24px'],
    [3.5, 8, '28px'],
    [4, 6, '24px'],
  ] as const)('is space(%s) wide on the theme’s spacing of %s', (steps, spacing, expected) => {
    render(themed(<Progress variant="circular" value={40} track circularSize={`space(${steps})`} />, spacing));
    expect(screen.getByTestId('progress-dial')).toHaveStyle({ width: expected, height: expected });
  });

  it('takes a size on the spacing scale with no track', () => {
    render(themed(<Progress variant="circular" value={40} circularSize="space(5)" />));
    expect(screen.getByTestId('progress-circular')).toHaveStyle({ width: '40px', height: '40px' });
  });

  it.each(['circular', 'linear', 'segmented', 'gradient', 'glass'] as const)(
    'says nothing of its own when decorative: %s',
    (variant) => {
      const { container } = render(themed(<Progress variant={variant} value={40} decorative centerContent="4" />));
      expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(0);
      expect(container.querySelectorAll('[aria-valuenow], [aria-valuemin], [aria-valuemax]')).toHaveLength(0);
      expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
      expect(container.querySelectorAll('[decorative]')).toHaveLength(0);
    },
  );

  it('stays a progressbar with its value when it is not', () => {
    render(themed(<Progress variant="circular" value={40} track decorative={false} />));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });

  it('leaves the centre readable', () => {
    render(themed(<Progress variant="circular" value={40} track decorative centerContent="4 min" />));
    expect(screen.getByText('4 min').closest('[aria-hidden="true"]')).toBeNull();
  });
});
