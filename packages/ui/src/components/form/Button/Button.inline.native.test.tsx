import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';

const styleOf = (id: string) => getComputedStyle(screen.getByTestId(id));

describe('Button inline (native)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([390, 1280])('is its own bare 40dp line on a %ipx window', (width) => {
    vi.stubGlobal('innerWidth', width);
    render(
      <Button variant="text" size="sm" inline fullWidth dataTestId="fix">
        Reconnect it
      </Button>,
    );
    const style = styleOf('fix');
    expect(style.minHeight).toBe('40px');
    expect(style.minWidth).toBe('0px');
    expect(style.paddingLeft).toBe('0px');
    expect(style.paddingRight).toBe('0px');
    // As wide as its label: `fullWidth` does not stretch it.
    expect(style.alignSelf).toBe('flex-start');
  });

  it('rises to a larger minTapHeight and never falls below 40', () => {
    render(
      <>
        <Button variant="text" inline minTapHeight={48} dataTestId="tall">
          x
        </Button>
        <Button variant="text" inline minTapHeight={32} dataTestId="low">
          x
        </Button>
      </>,
    );
    expect(styleOf('tall').minHeight).toBe('48px');
    expect(styleOf('low').minHeight).toBe('40px');
  });

  it('changes nothing on another variant', () => {
    render(
      <Button inline dataTestId="solid">
        x
      </Button>,
    );
    expect(styleOf('solid').minWidth).toBe('64px');
    expect(styleOf('solid').paddingLeft).not.toBe('0px');
  });
});
