import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fixedLayerStyle } from './FixedLayer';
import { FixedLayer } from './index';

/** `offset`, `offsetVar`, `maxWidth`, `radius` and the `snackbar` level: a notice under the page's header. */
const placed = { edge: 'top', box: null, zIndex: 1400 } as const;
const theme = createTheme();

const layer = (props: Partial<React.ComponentProps<typeof FixedLayer>>): HTMLElement => {
  render(
    <ThemeProvider theme={theme}>
      <FixedLayer edge="top" width="screen" dataTestId="notice" {...props}>Refused</FixedLayer>
    </ThemeProvider>,
  );
  return screen.getByTestId('notice');
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FixedLayer offset (web)', () => {
  it("takes the place of the margin, the safe area and the docked bar at its edge, and leaves the sides' room", () => {
    const style = fixedLayerStyle({ ...placed, margin: '16px', offset: '76px', clearance: '56px' });
    expect(style.top).toBe('76px');
    expect(style).not.toHaveProperty('marginTop');
    expect(style).not.toHaveProperty('paddingTop');
    expect(style.marginLeft).toBe('calc(16px + env(safe-area-inset-left, 0px))');
  });

  it('is read in spacing units, under the variable the page may set', () => {
    expect(layer({ offset: 9.5 }).style.top).toBe('76px');
    expect(layerTop({ offset: 9.5, offsetVar: '--page-notice-top' })).toBe('var(--page-notice-top, 76px)');
    expect(layerTop({ offsetVar: '--page-notice-top' })).toBe('0px');
  });

  it('counts in the height it reports', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 300, height: 80 }));
    const onHeightChange = vi.fn();
    layer({ offset: 2, onHeightChange });
    expect(onHeightChange).toHaveBeenLastCalledWith(96);
  });

  it('is measured again as the window resizes when the page may set it, and only then', () => {
    const heard = vi.spyOn(window, 'addEventListener');
    const left = vi.spyOn(window, 'removeEventListener');
    const resizes = (calls: unknown[][]): number => calls.filter(([type]) => type === 'resize').length;
    const height = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 300, height: 80 }));
    const onHeightChange = vi.fn();
    layer({ offset: 2, onHeightChange });
    const plain = resizes(heard.mock.calls);
    cleanup();
    heard.mockClear();
    left.mockClear();
    layer({ offset: 2, offsetVar: '--page-notice-top', onHeightChange });
    expect(resizes(heard.mock.calls)).toBeGreaterThan(plain);
    height.mockReturnValue(DOMRect.fromRect({ width: 300, height: 120 }));
    onHeightChange.mockClear();
    fireEvent(window, new Event('resize'));
    expect(onHeightChange).toHaveBeenCalledTimes(1);
    const added = resizes(heard.mock.calls);
    cleanup();
    expect(resizes(left.mock.calls)).toBe(added);
  });

  it('is drawn level with a toast', () => {
    expect(Number(layer({ layer: 'snackbar' }).style.zIndex)).toBe(theme.zIndex.snackbar);
  });
});

describe('FixedLayer maxWidth and radius (web)', () => {
  it('is centred on the screen, inside the margin and the safe area', () => {
    expect(fixedLayerStyle({ ...placed, margin: '16px', maxWidth: '440px' })).toMatchObject({
      left: 0,
      right: 0,
      width: 'min(440px, calc(100% - (2 * 16px + env(safe-area-inset-left, 0px) + env(safe-area-inset-right, 0px))))',
      marginLeft: 'auto',
      marginRight: 'auto',
    });
  });

  it('is centred in a column, and fills a narrower one', () => {
    expect(fixedLayerStyle({ ...placed, box: { left: 100, width: 600 }, maxWidth: '440px' })).toMatchObject({ left: 180, width: 440 });
    expect(fixedLayerStyle({ ...placed, box: { left: 100, width: 300 }, margin: '12px', maxWidth: '440px' })).toMatchObject({ left: 100, width: 276, marginLeft: '12px' });
  });

  it('sets a maxWidth that follows the type scale against the px of the column', () => {
    const style = () => fixedLayerStyle({ ...placed, box: { left: 100, width: 900 }, maxWidth: '20rem' });
    expect(style()).toMatchObject({ left: 390, width: 320 });
    doubleText();
    expect(style()).toMatchObject({ left: 230, width: 640 });
  });

  it('reads a number as design px on the type scale, and px(N) as that very px', () => {
    expect(layer({ maxWidth: 440, radius: 12 }).style.borderRadius).toBe('0.75rem');
    expect(layerWidthAtDoubleText(440)).toBe('880px');
    cleanup();
    expect(layer({ maxWidth: 'px(440)', radius: 'px(12)' }).style.borderRadius).toBe('12px');
    expect(layerWidthAtDoubleText('px(440)')).toBe('440px');
  });

  it('rounds the corners it is told to, and none otherwise', () => {
    expect(layer({ radius: 'px(12)', surface: 'paper' }).style.borderRadius).toBe('12px');
    expect(fixedLayerStyle(placed)).not.toHaveProperty('borderRadius');
  });
});

function layerTop(props: Partial<React.ComponentProps<typeof FixedLayer>>): string {
  cleanup();
  return layer(props).style.top;
}

/** The width drawn in a 1000px column, with the reader's text at twice its size. */
function layerWidthAtDoubleText(maxWidth: React.ComponentProps<typeof FixedLayer>['maxWidth']): string {
  cleanup();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 1000, height: 80 }));
  doubleText();
  return layer({ width: 'column', maxWidth }).style.width;
}

/** The page as with the reader's text at twice its size: the root's font is 32px. */
function doubleText(): void {
  const read = window.getComputedStyle.bind(window);
  const root = document.createElement('div');
  root.style.fontSize = '32px';
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => read(element === document.documentElement ? root : element, pseudo));
}
