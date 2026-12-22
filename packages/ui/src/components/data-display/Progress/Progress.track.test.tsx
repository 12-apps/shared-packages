import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Progress } from './Progress';

const theme = createTheme();
const draw = (ui: React.ReactElement): ReturnType<typeof render> =>
  render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);

const arc = (): SVGCircleElement =>
  screen.getByTestId('progress-circular').querySelector('circle') as SVGCircleElement;
const track = (): SVGCircleElement =>
  screen.getByTestId('progress-track').querySelector('circle') as SVGCircleElement;
const cap = (): string => getComputedStyle(arc()).getPropertyValue('stroke-linecap');

describe('Progress circular track and cap (web)', () => {
  // First on purpose: React reports an unknown prop once per name, so a later
  // case could not see what an earlier one had already leaked.
  it('keeps its own styling props off the progressbar', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      draw(<Progress variant="circular" value={40} track roundCap />);
      const bar = screen.getByRole('progressbar');
      expect(bar).not.toHaveAttribute('linecap');
      expect(bar).not.toHaveAttribute('tracked');
      expect(logged).not.toHaveBeenCalled();
    } finally {
      logged.mockRestore();
    }
  });

  it('draws the arc alone, with no cap, when neither is asked for', () => {
    const { container } = draw(<Progress variant="circular" value={40} />);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(screen.queryAllByTestId('progress-track')).toHaveLength(0);
    expect(cap()).toBe('');
    expect(getComputedStyle(screen.getByTestId('progress-circular')).position).toBe('');
  });

  it('draws the same markup for false as for absent', () => {
    const { container, unmount } = draw(<Progress variant="circular" value={40} />);
    const plain = container.innerHTML;
    unmount();
    const off = draw(<Progress variant="circular" value={40} track={false} roundCap={false} />);
    expect(off.container.innerHTML).toBe(plain);
  });

  it('draws a closed divider ring behind the arc, on the arc’s own circle', () => {
    draw(<Progress variant="circular" value={40} thickness={4.278} circularSize={32} track />);
    expect(track()).toHaveAttribute('stroke', theme.palette.divider);
    expect(track()).not.toHaveAttribute('stroke-dasharray');
    for (const name of ['cx', 'cy', 'r', 'stroke-width'])
      expect(Number(track().getAttribute(name))).toBeCloseTo(Number(arc().getAttribute(name)), 3);
    expect(screen.getByTestId('progress-track')).toHaveAttribute('viewBox', '22 22 44 44');
    const bar = screen.getByTestId('progress-circular');
    const box = getComputedStyle(screen.getByTestId('progress-track'));
    expect([box.width, box.height]).toEqual([bar.style.width, bar.style.height]);
    expect(cap()).toBe('');
  });

  it('keeps the track out of the progressbar and under its arc', () => {
    draw(<Progress variant="circular" value={40} track glow pulse centerContent="Center" />);
    const bar = screen.getByRole('progressbar');
    const ring = screen.getByTestId('progress-track');
    expect(bar).not.toContainElement(ring);
    expect(ring).toHaveAttribute('aria-hidden', 'true');
    expect(ring.nextElementSibling).toBe(bar);
    expect(getComputedStyle(bar).position).toBe('relative');
    expect(screen.getByTestId('progress-center')).toHaveTextContent('Center');
  });

  it.each([
    ['success', theme.palette.success.main],
    ['danger', theme.palette.error.main],
    ['divider', theme.palette.divider],
  ] as const)('draws the track in %s', (name, color) => {
    draw(<Progress variant="circular" value={40} track={name} />);
    expect(track()).toHaveAttribute('stroke', color);
  });

  it.each([
    ['nothing at 0', 0, ''],
    ['a cap on a partial arc', 40, 'round'],
    ['a cap on a full ring', 100, 'round'],
    ['a cap while indeterminate', undefined, 'round'],
  ] as const)('rounds %s', (_name, value, expected) => {
    draw(<Progress variant="circular" value={value} roundCap />);
    expect(cap()).toBe(expected);
    expect(screen.queryAllByTestId('progress-track')).toHaveLength(0);
  });

  it.each([0, 40, 100, undefined])('draws track and cap together at %s', (value) => {
    draw(<Progress variant="circular" value={value} track roundCap />);
    expect(track()).toHaveAttribute('stroke', theme.palette.divider);
    expect(cap()).toBe(value === 0 ? '' : 'round');
  });

  it.each(['linear', 'segmented', 'gradient', 'glass'] as const)(
    'ignores both for %s without forwarding them',
    (variant) => {
      const { container } = draw(<Progress variant={variant} value={60} track="info" roundCap />);
      expect(container.querySelectorAll('circle, [track], [roundcap]')).toHaveLength(0);
    },
  );

  it.each([
    ['style, all round', { style: { margin: 12 } }],
    ['style, one side', { style: { marginLeft: 12 } }],
    ['sx, all round', { sx: { m: 1.5 } }],
    ['sx, two sides', { sx: { mt: 1.5, mr: 2 } }],
    ['style, resized', { style: { width: 64, height: 64 } }],
    ['sx, resized', { sx: { width: 64, height: 64 } }],
  ] as const)('keeps the track on the arc’s box: %s', (_name, props) => {
    draw(<Progress variant="circular" value={40} track {...props} />);
    const bar = getComputedStyle(screen.getByTestId('progress-circular'));
    const ring = getComputedStyle(screen.getByTestId('progress-track'));
    for (const side of ['marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'width', 'height'] as const)
      expect(ring[side], side).toBe(bar[side]);
    expect([ring.position, ring.top, ring.left]).toEqual(['absolute', '0px', '0px']);
  });

  it('takes a transform where the arc does: from style, not from sx', () => {
    const scale = { transform: 'scale(1.5)' };
    const { unmount } = draw(<Progress variant="circular" value={40} track sx={scale} />);
    expect(screen.getByTestId('progress-circular').style.transform).toBe('rotate(-90deg)');
    expect(screen.getByTestId('progress-track').style.transform).toBe('none');
    unmount();
    draw(<Progress variant="circular" value={40} track style={scale} />);
    expect(screen.getByTestId('progress-circular').style.transform).toBe('scale(1.5)');
    expect(screen.getByTestId('progress-track').style.transform).toBe('scale(1.5)');
  });

  it.each([true, false])('leaves the caller’s props on the progressbar (track %s)', (on) => {
    draw(
      <Progress variant="circular" value={40} track={on} className="mine" style={{ opacity: 0.5 }}
        sx={{ color: 'rgb(1, 2, 3)', m: 1 }} aria-label="Time" data-kind="deadline" />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Time' });
    expect(bar).toHaveClass('mine');
    expect(bar).toHaveAttribute('data-kind', 'deadline');
    expect(getComputedStyle(bar)).toMatchObject({ color: 'rgb(1, 2, 3)', opacity: '0.5', marginLeft: '8px' });
    expect(document.querySelectorAll('[data-kind], [aria-label]')).toHaveLength(1);
    const wrapper = screen.getByTestId('progress');
    expect(wrapper).not.toHaveClass('mine');
    expect(wrapper).not.toHaveAttribute('style');
    expect(getComputedStyle(wrapper).marginLeft).toBe('');
  });

  it.each([true, false])('sizes the wrapper to the dial, never to the parent (track %s)', (on) => {
    draw(<Progress variant="circular" value={40} track={on} centerContent="3" />);
    const box = getComputedStyle(screen.getByTestId('progress'));
    expect([box.width, box.height]).toEqual(['fit-content', 'fit-content']);
  });
});
