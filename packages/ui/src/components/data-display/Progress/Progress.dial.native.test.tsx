import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Progress } from './Progress.native';
import { progressPaint } from './Progress.paint';
import { UiProvider } from '../../../provider/UiProvider.native';
import { worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();

/** Native half: the same sizes on the theme's spacing, and the same silence. */
describe('Progress as a dial (native)', () => {
  it('writes the colour of the arc as its stroke, after the track', () => {
    const { container } = render(<Progress variant="circular" value={40} color="info" track />);
    expect(Array.from(container.querySelectorAll('circle')).map((one) => one.getAttribute('stroke'))).toEqual([
      theme.palette.divider,
      theme.palette.info.main,
    ]);
  });

  it('writes its label to read on the arc a full dial draws under it', () => {
    render(<Progress variant="circular" value={100} color="warning" showLabel />);
    const label = getComputedStyle(screen.getByTestId('progress-label')).color;
    expect(worstRatio(label, [progressPaint(theme, theme.palette.warning).fill], 4.5)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([3, 3.5, 5])('is space(%s) wide on the theme’s spacing', (steps) => {
    render(<Progress variant="circular" value={40} track circularSize={`space(${steps})`} />);
    const width = `${theme.spacing(steps)}px`;
    expect(screen.getByTestId('progress-circular')).toHaveStyle({ width, height: width });
  });

  it('follows another spacing', () => {
    const roomy = createUiTheme({ spacingUnit: 10 });
    render(<UiProvider theme={roomy}><Progress variant="circular" value={40} circularSize="space(3)" /></UiProvider>);
    expect(screen.getByTestId('progress-circular')).toHaveStyle({ width: '30px' });
  });

  it.each(['circular', 'linear', 'segmented'] as const)('says nothing of its own when decorative: %s', (variant) => {
    const { container } = render(<Progress variant={variant} value={40} decorative />);
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(0);
    expect(container.querySelectorAll('[aria-valuenow], [aria-valuemin], [aria-valuemax]')).toHaveLength(0);
    expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('stays a progressbar with its value when it is not', () => {
    render(<Progress variant="circular" value={40} decorative={false} />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });
});
