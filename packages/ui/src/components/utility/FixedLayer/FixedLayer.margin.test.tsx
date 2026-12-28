import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fixedLayerStyle } from './FixedLayer';
import { FIXED_LAYER_ROOM_VAR, FixedLayer } from './index';

/** `margin`: room OUTSIDE the box, where the page shows and takes the taps. The browser half is `FixedLayer.test.stories.tsx`. */
const placed = { edge: 'bottom', box: null, zIndex: 1100 } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FixedLayer margin (web)', () => {
  it('across the screen: the room and the safe-area insets are outside the box, none inside', () => {
    const style = fixedLayerStyle({ ...placed, margin: '12px' });
    expect(style).toMatchObject({
      bottom: 0,
      left: 0,
      right: 0,
      marginBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
      marginLeft: 'calc(12px + env(safe-area-inset-left, 0px))',
      marginRight: 'calc(12px + env(safe-area-inset-right, 0px))',
    });
    expect(Object.keys(style).filter((key) => key.startsWith('padding'))).toEqual([]);
    expect(style).not.toHaveProperty('marginTop');
  });

  it('on the top edge the room is above it', () => {
    const style = fixedLayerStyle({ ...placed, edge: 'top', margin: '12px' });
    expect(style.marginTop).toBe('calc(12px + env(safe-area-inset-top, 0px))');
    expect(style).not.toHaveProperty('marginBottom');
  });

  it('in a column it is narrower by both sides and stands off the docked bar', () => {
    const style = fixedLayerStyle({ ...placed, box: { left: 100, width: 300 }, clearance: '60px', margin: '12px' });
    expect(style).toMatchObject({ left: 100, width: 276, marginLeft: '12px', marginRight: '12px', bottom: '60px' });
    expect(style.marginBottom).toBe('calc(12px + max(0px, calc(env(safe-area-inset-bottom, 0px) - 60px)))');
  });

  it.each([null, { left: 100, width: 300 }])('none and an empty one place it as before (box %j)', (box) => {
    const none = fixedLayerStyle({ ...placed, box });
    expect(fixedLayerStyle({ ...placed, box, margin: '' })).toEqual(none);
    expect(Object.keys(none).filter((key) => key.startsWith('margin'))).toEqual([]);
    expect(none.paddingBottom).toBe('env(safe-area-inset-bottom, 0px)');
  });

  it('is read in spacing units, and the height it reports includes the held edge', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 300, height: 80 }));
    const computed = window.getComputedStyle.bind(window);
    // jsdom drops `calc()` over `env()`: the layer answers the px a browser computes.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = computed(element);
      if (element.getAttribute('data-testid') !== 'card') return style;
      return new Proxy(style, {
        get: (target, key) => (key === 'marginBottom' ? '12px' : (Reflect.get(target, key) as unknown)),
      });
    });
    const onHeightChange = vi.fn();
    render(
      <ThemeProvider theme={createTheme()}>
        <div><FixedLayer margin={1.5} onHeightChange={onHeightChange} dataTestId="card">Instalar</FixedLayer></div>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('card').style.marginLeft).toBe('12px');
    expect(onHeightChange).toHaveBeenLastCalledWith(92);
    expect(document.documentElement.style.getPropertyValue(FIXED_LAYER_ROOM_VAR.bottom)).toBe('92px');
  });
});
