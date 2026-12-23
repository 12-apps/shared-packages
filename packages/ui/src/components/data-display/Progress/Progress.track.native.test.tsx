import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { circularCircumference, circularDashOffset, progressPalette } from './Progress.metrics';
import { Progress } from './Progress.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const night = createUiTheme({ mode: 'dark' });

const circleIn = (testId: string): SVGCircleElement =>
  screen.getByTestId(testId).querySelector('circle') as unknown as SVGCircleElement;
const arc = (): SVGCircleElement => circleIn('progress-circular');
const track = (): SVGCircleElement => circleIn('progress-track');

describe('Progress circular track and cap (native)', () => {
  it('draws the arc alone, with no cap, when neither is asked for', () => {
    const { container } = render(<Progress variant="circular" value={40} />);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(screen.queryAllByTestId('progress-track')).toHaveLength(0);
    expect(arc()).not.toHaveAttribute('stroke-linecap');
  });

  it('draws the same markup for false as for absent', () => {
    const { container, unmount } = render(<Progress variant="circular" value={40} />);
    const plain = container.innerHTML;
    unmount();
    const off = render(<Progress variant="circular" value={40} track={false} roundCap={false} />);
    expect(off.container.innerHTML).toBe(plain);
  });

  it('draws a closed divider ring behind the arc, on the arc’s own circle', () => {
    render(<Progress variant="circular" value={40} thickness={4.278} circularSize={32} track />);
    expect(track()).toHaveAttribute('stroke', theme.palette.divider);
    expect(track()).not.toHaveAttribute('stroke-dasharray');
    for (const name of ['cx', 'cy', 'r', 'stroke-width'])
      expect(track().getAttribute(name)).toBe(arc().getAttribute(name));
    expect(arc()).not.toHaveAttribute('stroke-linecap');
  });

  it('keeps the track on the dial, under the arc, when the wrapper is stretched', () => {
    render(
      <Progress variant="circular" value={40} track glow pulse style={{ width: 600 }} centerContent="Center" />,
    );
    const bar = screen.getByRole('progressbar');
    const ring = screen.getByTestId('progress-track');
    expect(bar).not.toContainElement(ring);
    expect(ring).toHaveAttribute('aria-hidden', 'true');
    expect(ring.nextElementSibling).toBe(bar);
    expect(ring.parentElement?.style.width).toBe('40px');
    expect(screen.getByTestId('progress-center')).toHaveTextContent('Center');
  });

  it.each(['success', 'danger', 'neutral'] as const)('draws the track in %s', (name) => {
    render(<Progress variant="circular" value={40} track={name} />);
    expect(track()).toHaveAttribute('stroke', progressPalette(theme, name).main);
  });

  it('reads the divider from the theme in force', () => {
    render(
      <UiProvider theme={night}>
        <Progress variant="circular" value={40} track="divider" />
      </UiProvider>,
    );
    expect(night.palette.divider).not.toBe(theme.palette.divider);
    expect(track()).toHaveAttribute('stroke', night.palette.divider);
  });

  it.each([
    ['nothing at 0', 0, null],
    ['a cap on a partial arc', 40, 'round'],
    ['a cap on a full ring', 100, 'round'],
    ['a cap while indeterminate', undefined, 'round'],
  ] as const)('rounds %s', (_name, value, expected) => {
    render(<Progress variant="circular" value={value} roundCap />);
    expect(arc().getAttribute('stroke-linecap')).toBe(expected);
    expect(screen.queryAllByTestId('progress-track')).toHaveLength(0);
  });

  it.each([0, 40, 100])('leaves the arc’s sweep alone at %s with both', (value) => {
    render(<Progress variant="circular" value={value} track roundCap />);
    expect(track()).toHaveAttribute('stroke', theme.palette.divider);
    expect(Number(arc().getAttribute('stroke-dasharray'))).toBeCloseTo(circularCircumference(4), 3);
    expect(Number(arc().getAttribute('stroke-dashoffset'))).toBeCloseTo(circularDashOffset(value, 4), 3);
  });

  it.each(['linear', 'segmented', 'gradient', 'glass'] as const)(
    'ignores both for %s without forwarding them',
    (variant) => {
      const { container } = render(<Progress variant={variant} value={60} track="info" roundCap />);
      expect(container.querySelectorAll('circle, [track], [roundcap]')).toHaveLength(0);
    },
  );
});
