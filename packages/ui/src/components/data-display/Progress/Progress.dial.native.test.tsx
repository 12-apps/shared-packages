import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Progress } from './Progress.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { roleOnTrack } from '../../../tokens/mark-on-track';

const theme = createUiTheme();

/** Native half: the same sizes on the theme's spacing, and the same silence. */
describe('Progress as a dial (native)', () => {
  it('writes the colour of the arc as its stroke, after the track', () => {
    const { container } = render(<Progress variant="circular" value={40} color="info" track />);
    expect(Array.from(container.querySelectorAll('circle')).map((one) => one.getAttribute('stroke'))).toEqual([
      theme.palette.divider,
      roleOnTrack(theme, theme.palette.info, theme.palette.divider),
    ]);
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
