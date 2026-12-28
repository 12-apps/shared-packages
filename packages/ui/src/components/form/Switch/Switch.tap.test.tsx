/**
 * `tapSize` on the web Switch: a press beside the drawn control toggles it, once,
 * and only while it can be used. jsdom lays nothing out, so the area's size is
 * read from the CSS it states and overlaps are given by hand; the browser's own
 * hit testing is `TapSizeTest` in `Switch.test.stories.tsx`.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Switch } from './Switch';
import { nearestTapArea } from '../../../platform/tap-nearest';

const area = (id = 's'): HTMLLabelElement => screen.getByTestId(`${id}-tap-area`);

afterEach(() => {
  Reflect.deleteProperty(document, 'elementsFromPoint');
});

/** Puts these areas under every point, each with its middle at the given height. */
const overlap = (middles: Array<[HTMLElement, number]>): void => {
  for (const [element, middle] of middles) {
    element.getBoundingClientRect = () => new DOMRect(0, middle - 22, 50, 44);
  }
  // eslint-disable-next-line test-flakiness/no-global-state-mutation -- jsdom has no hit testing; `afterEach` removes it.
  document.elementsFromPoint = () => middles.map(([element]) => element);
};

describe('Switch tapSize (web)', () => {
  it('draws no area and no extra attribute when unset', () => {
    const { container } = render(<Switch dataTestId="s" />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('s-tap-area')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('<label');
    expect(container.innerHTML.toLowerCase()).not.toContain('tapsize');
  });

  it('writes no attribute of its own on the control when set', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(area().parentElement?.innerHTML.toLowerCase()).not.toContain('tapsize');
  });

  it('toggles from the area, and a row around it hears one click', () => {
    const onChange = vi.fn();
    const onRow = vi.fn();
    render(
      <div onClick={onRow}>
        <Switch dataTestId="s" tapSize={44} onChange={onChange} />
      </div>,
    );
    fireEvent.click(area());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[1]).toBe(true);
    expect(onRow).toHaveBeenCalledTimes(1);
  });

  it.each(['disabled', 'loading'] as const)('does nothing while %s', (flag) => {
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} onChange={onChange} {...{ [flag]: true }} />);
    fireEvent.click(area());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('adds nothing to the name, and works beside a visible label', () => {
    const onChange = vi.fn();
    render(<Switch dataTestId="s" tapSize={44} label="Notices" onChange={onChange} />);
    expect(screen.getByRole('checkbox', { name: 'Notices' })).toBeInTheDocument();
    expect(area()).toHaveAttribute('aria-hidden', 'true');
    fireEvent.click(area());
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['default', 14, 44],
    ['compact', 12.6, 44],
    ['comfortable', 15.4, 48.4],
  ])('is at least 44px at the %s density', (_name, fontSize, expected) => {
    render(
      <ThemeProvider theme={createTheme({ typography: { fontSize } })}>
        <Switch dataTestId="s" tapSize={44} />
      </ThemeProvider>,
    );
    const { minWidth, minHeight } = getComputedStyle(area());
    expect(parseFloat(minWidth) * 16).toBeCloseTo(expected, 1);
    expect(minHeight).toBe(minWidth);
  });

  it('gives a touch two rows share to the nearer switch', () => {
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        <Switch dataTestId="a" tapSize={44} onChange={first} />
        <Switch dataTestId="b" tapSize={44} onChange={second} />
      </>,
    );
    overlap([[area('b'), 45], [area('a'), 15]]);

    fireEvent.click(area('b'), { clientX: 25, clientY: 29 });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();

    fireEvent.click(area('b'), { clientX: 25, clientY: 31 });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('gives a touch nearer a disabled switch to nobody', () => {
    const live = vi.fn();
    render(
      <>
        <Switch dataTestId="a" tapSize={44} disabled />
        <Switch dataTestId="b" tapSize={44} onChange={live} />
      </>,
    );
    overlap([[area('b'), 45], [area('a'), 15]]);
    fireEvent.click(area('b'), { clientX: 25, clientY: 29 });
    expect(live).not.toHaveBeenCalled();
  });
});

describe('nearestTapArea', () => {
  it('keeps the area the browser chose where hit testing is missing', () => {
    render(<Switch dataTestId="s" tapSize={44} />);
    expect(nearestTapArea(area(), 0, 0)).toBe(area());
  });
});
