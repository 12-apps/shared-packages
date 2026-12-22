import { createTheme } from '@mui/material/styles/index.js';
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button';
import { buttonInline } from './Button.styles';

/** A window `width` wide under a mouse or a finger, for the two queries `inline` asks. */
function mockDevice(initial: { width: number; coarse: boolean }) {
  const device = { ...initial };
  const listeners = new Set<() => void>();
  const matchMedia = vi.fn((query: string) => ({
    get matches() {
      if (query === '(pointer: coarse)') return device.coarse;
      const max = /^\(max-width:([\d.]+)px\)$/.exec(query);
      return max !== null && device.width <= Number(max[1]);
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  vi.stubGlobal('matchMedia', matchMedia);
  return {
    matchMedia,
    change(next: Partial<typeof device>) {
      Object.assign(device, next);
      for (const fn of listeners) fn();
    },
  };
}

const IN_LINE = { padding: '0px', minWidth: '0', minHeight: '0', verticalAlign: 'baseline', display: 'inline-flex' };
const OWN_LINE = { padding: '0px', minWidth: '0', minHeight: '2.5rem', display: 'flex', width: 'fit-content' };

const inlineButton = (
  <Button variant="text" size="sm" inline dataTestId="fix">
    Reconnect it
  </Button>
);

describe('Button inline (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sits in the line, unpadded and on the baseline, with a mouse at md or wider', () => {
    mockDevice({ width: 900, coarse: false });
    render(inlineButton);
    expect(screen.getByTestId('fix')).toHaveStyle(IN_LINE);
  });

  it('takes its own 40px line below md', () => {
    mockDevice({ width: 899, coarse: false });
    render(inlineButton);
    expect(screen.getByTestId('fix')).toHaveStyle(OWN_LINE);
  });

  it('takes its own 40px line on a coarse pointer, however wide the window', () => {
    mockDevice({ width: 1920, coarse: true });
    render(inlineButton);
    expect(screen.getByTestId('fix')).toHaveStyle(OWN_LINE);
  });

  it('stays as wide as its label in the sentence, fullWidth or not', () => {
    mockDevice({ width: 1280, coarse: false });
    render(
      <Button variant="text" inline fullWidth dataTestId="fix">
        Reconnect it
      </Button>,
    );
    expect(screen.getByTestId('fix')).toHaveStyle({ width: 'auto' });
  });

  it('moves with the window and the pointer, keeping the same element', () => {
    const { change } = mockDevice({ width: 1280, coarse: false });
    render(inlineButton);
    const button = screen.getByTestId('fix');
    act(() => change({ coarse: true }));
    expect(button).toHaveStyle(OWN_LINE);
    act(() => change({ coarse: false }));
    expect(button).toHaveStyle(IN_LINE);
    act(() => change({ width: 390 }));
    expect(button).toHaveStyle(OWN_LINE);
    expect(screen.getByTestId('fix')).toBe(button);
  });

  it('raises its own line to a larger minTapHeight, never below 40, and ignores it in the sentence', () => {
    const theme = createTheme();
    expect(buttonInline('ownLine', 48)(theme)).toMatchObject({ minHeight: '3rem' });
    expect(buttonInline('ownLine', 32)(theme)).toMatchObject({ minHeight: '2.5rem' });
    expect(buttonInline('sentence', 48)(theme)).toMatchObject({ minHeight: 0 });
  });

  it('hands the ref through and keeps the flag off the element', () => {
    mockDevice({ width: 1280, coarse: false });
    const ref = React.createRef<HTMLButtonElement>();
    render(
      <Button variant="text" inline ref={ref} dataTestId="fix">
        x
      </Button>,
    );
    expect(ref.current).toBe(screen.getByTestId('fix'));
    expect(ref.current).not.toHaveAttribute('inline');
  });

  it('changes nothing on another variant, and a button without it asks no media query', () => {
    const { matchMedia } = mockDevice({ width: 390, coarse: true });
    render(
      <>
        <Button inline dataTestId="solid">
          x
        </Button>
        <Button variant="text" dataTestId="text">
          x
        </Button>
      </>,
    );
    for (const id of ['solid', 'text']) expect(screen.getByTestId(id)).toHaveStyle({ display: 'inline-flex', minWidth: '64px' });
    expect(screen.getByTestId('solid')).not.toHaveAttribute('inline');
    expect(matchMedia).not.toHaveBeenCalled();
  });
});
