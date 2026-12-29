import { createTheme } from '@mui/material/styles/index.js';
import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ToastCard, ToastNote, ToastSurface } from './ToastCard';
import { ToastLane, ToastLayer, ToastSlot } from './ToastLayer';
import { stackedOverlayZIndex } from '../../../tokens/layers';

const sheets = (): string[] => [...document.querySelectorAll('style')].map((sheet) => sheet.textContent ?? '');

/** What the sheets say of `element`, as written: jsdom computes no `env()` and keeps no animation. */
const rulesOf = (element: HTMLElement): string =>
  sheets()
    .filter((text) => [...element.classList].some((name) => text.includes(name)))
    .join('\n');

/** The steps of the animation `element` names. */
const stepsOf = (element: HTMLElement): string => {
  const name = /animation:([\w-]+)/.exec(rulesOf(element))?.[1] ?? 'no animation';
  return sheets().filter((text) => text.includes(`@keyframes ${name}`)).join('\n');
};

/** One rule's declarations, each on its own: their order draws nothing. */
const declarations = (body = ''): string[] => body.split(';').filter(Boolean);

const card = (severity: 'success' | 'loading'): React.JSX.Element => (
  <ToastCard message="Order saved" severity={severity} actions={[]} dismissible={false} dismissLabel="Close" onAction={vi.fn()} onClose={vi.fn()} />
);

const STACKED = { display: 'flex', flexDirection: 'column', gap: '8px' };
const drawn = (element: HTMLElement) => {
  const { display, flexDirection, gap } = getComputedStyle(element);
  return { display, flexDirection, gap };
};

/** A gap off an edge of the window, past its safe area and `bar`. */
const off = (edge: 'top' | 'bottom', bar = ''): string => `${edge}:calc(env(safe-area-inset-${edge}, 0px) + ${bar}0.75rem)`;

describe('where the layer stands', () => {
  it('stands a gap off the top and the bottom, past the safe area', () => {
    render(<ToastLayer testId="layer">{null}</ToastLayer>);

    const rules = rulesOf(screen.getByTestId('layer'));
    expect(rules).toContain(off('top'));
    expect(rules).toContain(off('bottom'));
  });

  it.each([
    [64, '64px'],
    ['4rem', '4rem'],
  ] as const)('stands a gap above a bar of %s at the bottom, and is not held by the top', (offset, bar) => {
    render(<ToastLayer edge="bottom" offset={offset} testId="layer">{null}</ToastLayer>);

    const rules = rulesOf(screen.getByTestId('layer'));
    expect(rules).toContain(off('bottom', `${bar} + `));
    expect(rules).not.toMatch(/[{;]top:/);
  });

  it('stacks what it holds, in the column, the slot and the lane', () => {
    render(
      <ToastLayer testId="layer">
        <ToastLane>{card('success')}</ToastLane>
        <ToastSlot onReady={vi.fn()} testId="slot" />
      </ToastLayer>,
    );

    const lane = screen.getByTestId('toast').parentElement as HTMLElement;
    expect([screen.getByTestId('layer'), screen.getByTestId('slot'), lane].map(drawn)).toEqual([STACKED, STACKED, STACKED]);
  });
});

describe('what the layer is to the page', () => {
  it('is no wider than a phone, over every sheet, and takes no tap', () => {
    render(<ToastLayer testId="layer">{null}</ToastLayer>);

    const { maxWidth, zIndex, pointerEvents } = getComputedStyle(screen.getByTestId('layer'));
    expect({ maxWidth, pointerEvents }).toEqual({ maxWidth: `${createTheme().breakpoints.values.sm}px`, pointerEvents: 'none' });
    expect(Number(zIndex)).toBeGreaterThan(stackedOverlayZIndex(createTheme()));
  });
});

describe('the marker a host and a probe look for', () => {
  it('is on the column itself at the top', () => {
    render(<ToastLayer testId="layer"><p>Saved</p></ToastLayer>);

    expect(screen.getByText('Saved').closest('[data-ui-toast-column]')).toBe(screen.getByTestId('layer'));
    expect(screen.getByTestId('layer').getAttribute('data-ui-toast-column')).toBe('');
  });

  it('is inside the lane at the bottom, on an element that draws no box', () => {
    render(<ToastLayer edge="bottom" testId="layer"><p>Saved</p></ToastLayer>);

    const marker = screen.getByText('Saved').closest('[data-ui-toast-column]') as HTMLElement;
    expect(marker.parentElement).toBe(screen.getByTestId('layer'));
    expect(getComputedStyle(marker).display).toBe('contents');
    expect(screen.getByTestId('layer').hasAttribute('data-ui-toast-column')).toBe(false);
  });
});

describe('while a sheet is open', () => {
  it('stays announced when the rest of the page is marked aria-hidden', async () => {
    render(<ToastLayer testId="layer">{null}</ToastLayer>);

    screen.getByTestId('layer').setAttribute('aria-hidden', 'true');
    await waitFor(() => expect(screen.getByTestId('layer').hasAttribute('aria-hidden')).toBe(false));
  });
});

describe('the frame of each surface', () => {
  const placed = (testId: string) => {
    const { alignSelf, paddingTop, paddingBottom, paddingLeft, paddingRight } = getComputedStyle(screen.getByTestId(testId));
    return { alignSelf, padding: [paddingTop, paddingRight, paddingBottom, paddingLeft] };
  };

  it('pads a card and a note, centres the note, and leaves a bare surface as it is', () => {
    render(<>{card('success')}<ToastNote testId="note">2 more</ToastNote><ToastSurface testId="surface">Receipt</ToastSurface></>);

    expect(placed('toast')).toEqual({ alignSelf: '', padding: ['8px', '12px', '8px', '12px'] });
    expect(placed('note')).toEqual({ alignSelf: 'center', padding: ['2px', '12px', '2px', '12px'] });
    expect(placed('surface')).toEqual({ alignSelf: '', padding: ['', '', '', ''] });
  });

  it('takes taps in a layer that takes none, and stands off the page by its shadow', () => {
    render(<ToastLayer>{card('success')}</ToastLayer>);

    const { pointerEvents, boxShadow } = getComputedStyle(screen.getByTestId('toast'));
    expect(pointerEvents).toBe('auto');
    expect(boxShadow).toBe('0 0.625rem 1.75rem rgba(0, 0, 0, 0.28)');
  });

  it('is marked as an overlay', () => {
    render(card('success'));

    expect(screen.getByTestId('toast').hasAttribute('data-ui-overlay')).toBe(true);
  });

  it('fades the ink of a disabled button and its edge', () => {
    render(card('success'));

    const faded = declarations(/\.MuiButton-root\.Mui-disabled\{([^}]*)\}/.exec(rulesOf(screen.getByTestId('toast')))?.[1]);
    expect(faded).toContainEqual(expect.stringMatching(/^color:rgba\([^)]*, ?0\.4\)$/));
    expect(faded).toContainEqual(expect.stringMatching(/^border-color:rgba\([^)]*, ?0\.2\)$/));
  });
});

describe('what moves', () => {
  it('brings a card in from above, faded', () => {
    render(card('success'));

    const start = declarations(/(?:from|\b0%)\{([^}]*)\}/.exec(stepsOf(screen.getByTestId('toast')))?.[1]);
    expect(start).toContain('opacity:0');
    expect(start).toContain('transform:translateY(-0.5rem)');
  });

  it('turns the mark of a toast that waits', () => {
    render(card('loading'));

    const turn = /animation:([^;}]*)/.exec(rulesOf(screen.getByTestId('toast-spinner')))?.[1]?.split(' ');
    expect(turn).toEqual(expect.arrayContaining(['0.8s', 'linear', 'infinite']));
  });

  it('moves nothing for a reader who asks for less motion', () => {
    render(card('loading'));

    const still = /@media \(prefers-reduced-motion: reduce\)\{[^{]*\{[^}]*animation:none;?\}/;
    expect(rulesOf(screen.getByTestId('toast'))).toMatch(still);
    expect(rulesOf(screen.getByTestId('toast-spinner'))).toMatch(still);
  });
});
