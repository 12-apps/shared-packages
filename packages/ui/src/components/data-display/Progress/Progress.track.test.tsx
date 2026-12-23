import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { render, screen, waitFor } from '@testing-library/react';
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
    expect([box.width, box.height, bar.style.width, bar.style.height]).toEqual(Array(4).fill('100%'));
    expect(screen.getByTestId('progress-dial')).toHaveStyle({ width: '2rem', height: '2rem' });
    const drawing = getComputedStyle(arc().ownerSVGElement as SVGSVGElement);
    expect([drawing.width, drawing.height]).toEqual(['100%', '100%']);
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
    ['class', { className: 'mine' }, 'marginTop', '7px'],
    ['classes.root', { classes: { root: 'mine' } }, 'marginTop', '7px'],
    ['classes.indeterminate', { classes: { indeterminate: 'mine' } }, 'marginTop', '7px'],
    ['classes.colorPrimary', { classes: { colorPrimary: 'mine' } }, 'marginTop', '7px'],
    ['style margin', { style: { marginTop: 12 } }, 'marginTop', '12px'],
    ['style percent margin', { style: { marginLeft: '10%' } }, 'marginLeft', '10%'],
    ['sx margin', { sx: { mt: 1.5 } }, 'marginTop', '12px'],
    ['style width', { style: { width: 64 } }, 'width', '64px'],
    ['style position', { style: { position: 'absolute', right: 3 } }, 'right', '3px'],
    ['sx position', { sx: { position: 'absolute', top: 5 } }, 'top', '5px'],
    ['style transform', { style: { transform: 'scale(1.5)' } }, 'transform', 'scale(1.5)'],
    ['sx transform', { sx: { transform: 'scale(1.5)' } }, 'transform', 'scale(1.5)'],
    ['background', { sx: { bgcolor: 'rgb(1, 2, 3)' } }, 'backgroundColor', 'rgb(1, 2, 3)'],
    ['border', { style: { borderTopWidth: 3 } }, 'borderTopWidth', '3px'],
    ['shadow', { style: { boxShadow: '0 0 4px red' } }, 'boxShadow', '0 0 4px red'],
    ['opacity', { sx: { opacity: 0.5 } }, 'opacity', '0.5'],
  ] as const)('applies a caller’s %s once, to the box of track, arc and centre', (_name, props, name, set) => {
    // Indeterminate: the spin writes its own transform on the arc.
    const { container } = draw(
      <>
        <style>{'.mine { margin-top: 7px }'}</style>
        <Progress variant="circular" track centerContent="3" {...props} />
      </>,
    );
    const box = screen.getByTestId('progress-dial');
    for (const part of ['circular', 'track', 'center'])
      expect(box).toContainElement(screen.getByTestId(`progress-${part}`));
    const styled = [...container.querySelectorAll('*')].filter((el) => getComputedStyle(el)[name] === set);
    expect(styled).toEqual([box]);
  });

  it.each([
    ['style', { style: { color: 'rgb(1, 2, 3)' } }],
    ['sx', { sx: { color: 'rgb(1, 2, 3)' } }],
  ])('tints the arc with a caller’s colour from %s only without a track', (_name, props) => {
    const tint = (): string => getComputedStyle(screen.getByRole('progressbar')).color;
    const { unmount } = draw(<Progress variant="circular" value={40} {...props} />);
    expect(tint()).toBe('rgb(1, 2, 3)');
    unmount();
    draw(<Progress variant="circular" value={40} color="success" track {...props} />);
    expect(tint()).toBe(getComputedStyle(Object.assign(document.createElement('i'), { style: `color:${theme.palette.success.main}` })).color);
  });

  it.each([true, false])('leaves aria, data, id and events on the progressbar (track %s)', async (on) => {
    const click = vi.fn();
    const { container } = draw(
      <Progress variant="circular" value={40} track={on} id="mine" aria-label="Time" data-kind="deadline"
        onClick={click} />,
    );
    const bar = screen.getByRole('progressbar', { name: 'Time' });
    expect([...container.querySelectorAll('[data-kind], [aria-label], [id]')]).toEqual([bar]);
    expect(bar).toHaveAttribute('id', 'mine');
    bar.click();
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
  });

  it('leaves the root styling on the arc without a track, and the wrapper to its parent', () => {
    draw(
      <Progress variant="circular" value={40} showLabel className="mine" style={{ margin: '0 auto' }}
        sx={{ alignSelf: 'center' }} />,
    );
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveClass('mine');
    expect(getComputedStyle(bar)).toMatchObject({ marginLeft: 'auto', marginRight: 'auto', alignSelf: 'center' });
    expect(screen.queryAllByTestId('progress-dial')).toHaveLength(0);
    const wrapper = getComputedStyle(screen.getByTestId('progress'));
    expect([wrapper.width, wrapper.height]).toEqual(['', '']);
  });

  it.each([
    ['the dial when nothing is styled', {}, ['2.5rem', '2.5rem', '', '']],
    ['the wrapper under a style', { style: { margin: '0 auto' } }, ['', '', '0px', '0px']],
    ['the wrapper under an sx', { sx: { mx: 'auto' } }, ['', '', '0px', '0px']],
    ['the wrapper under a class', { className: 'mine' }, ['', '', '0px', '0px']],
    ['the wrapper under classes.root', { classes: { root: 'mine' } }, ['', '', '0px', '0px']],
    ['the wrapper under classes.determinate', { classes: { determinate: 'mine' } }, ['', '', '0px', '0px']],
    ['the wrapper under classes.colorPrimary', { classes: { colorPrimary: 'mine' } }, ['', '', '0px', '0px']],
    ['the dial under a class of its svg', { classes: { svg: 'mine' } as object }, ['2.5rem', '2.5rem', '', '']],
  ] as const)('lays the centre over %s, without a track', (_name, props, expected) => {
    draw(<Progress variant="circular" value={40} centerContent="3" {...props} />);
    const box = getComputedStyle(screen.getByTestId('progress-center'));
    expect([box.width, box.height, box.right, box.bottom]).toEqual(expected);
  });

  const spaced = { marginTop: 7, paddingLeft: 7 };
  it.each([
    ['styleOverrides', { styleOverrides: { root: spaced } }],
    ['variants', { variants: [{ props: {}, style: spaced }] }],
    ['defaultProps', { defaultProps: { style: spaced } }],
  ])('holds the dial together under a theme’s %s', (_name, MuiCircularProgress) => {
    const themed = createTheme({ components: { MuiCircularProgress } });
    const dial = (on: boolean): React.ReactElement => (
      <ThemeProvider theme={themed}>
        <Progress variant="circular" value={40} track={on} centerContent="3" />
      </ThemeProvider>
    );
    const { rerender } = render(dial(true));
    const box = getComputedStyle(screen.getByRole('progressbar'));
    expect([box.marginTop, box.paddingLeft]).toEqual(['0px', '0px']);
    rerender(dial(false));
    expect(getComputedStyle(screen.getByRole('progressbar')).marginTop).toBe('7px');
    expect(getComputedStyle(screen.getByTestId('progress-center')).right).toBe('0px');
  });

  it('holds the tracked arc on its track under a stylesheet that names the arc', () => {
    draw(
      <>
        <style>{'#mine { margin-top: 7px; padding-left: 7px; border: 7px solid; top: 7px }'}</style>
        <Progress variant="circular" value={40} track id="mine" classes={{ circle: 'drawn' } as object} />
      </>,
    );
    const box = getComputedStyle(screen.getByRole('progressbar'));
    expect([box.marginTop, box.paddingLeft, box.borderTopWidth, box.top]).toEqual(Array(4).fill('0px'));
    expect(arc()).toHaveClass('drawn');
  });
});
