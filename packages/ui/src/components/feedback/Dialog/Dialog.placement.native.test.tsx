import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';

import { Dialog } from './Dialog.native';
import { placeByWidth, type DialogPlacementOptions } from './Dialog.placement.native';
import type { DialogProps } from './Dialog.types.native';
import { DialogContent } from './DialogParts.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import { phone, type Phone } from '../../../__tests__/soft-keyboard';
import { UiProvider } from '../../../provider/UiProvider.native';

/** react-native-web reads the window from `documentElement`, which jsdom leaves at 0. */
function setWindow(width: number, height: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => {
  setWindow(0, 0);
});

const PORTRAIT: EdgeInsets = { top: 47, bottom: 34, left: 0, right: 0 };
const LANDSCAPE: EdgeInsets = { top: 0, bottom: 21, left: 59, right: 59 };

interface Drawn extends Partial<Omit<DialogProps, 'placement'>> {
  options?: DialogPlacementOptions;
  insets?: EdgeInsets | null;
}

const dialog = ({ options, insets = null, ...props }: Drawn = {}) => (
  <SafeAreaInsetsContext.Provider value={insets}>
    <Dialog open title="Title" onClose={() => undefined} dataTestId="d" placement={placeByWidth(options)} {...props}>
      <DialogContent>body</DialogContent>
    </Dialog>
  </SafeAreaInsetsContext.Provider>
);

const paper = () => screen.getByTestId('d');
const overlay = () => paper().parentElement as HTMLElement;

/** Draws it in a window of this size; answers the paper's and the overlay's styles. */
function drawnAt(width: number, height: number, drawn: Drawn = {}) {
  setWindow(width, height);
  const view = render(dialog(drawn));
  return { view, paper: getComputedStyle(paper()), overlay: getComputedStyle(overlay()) };
}

const SIDES = (style: CSSStyleDeclaration) => [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];

describe('Dialog placeByWidth (native)', () => {
  it('is the screen below the offset at 389dp, square', () => {
    const drawn = drawnAt(389, 800, { options: { topOffset: 40 } });
    expect(drawn.overlay).toMatchObject({ paddingTop: '40px', justifyContent: 'flex-end' });
    expect(drawn.paper).toMatchObject({ width: '100%', height: '100%', maxWidth: '100%', borderTopLeftRadius: '0px', borderTopRightRadius: '0px' });
  });

  it('is a sheet from 390dp, 90% of the window at most, rounded on both top corners only', () => {
    const drawn = drawnAt(390, 800);
    expect(drawn.paper).toMatchObject({
      height: '',
      maxHeight: '720px',
      borderTopLeftRadius: '16px',
      borderTopRightRadius: '16px',
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
    });
  });

  it('is still the sheet at 899dp, giving way to the offset where 90% would reach past it', () => {
    const drawn = drawnAt(899, 800, { options: { topOffset: 100, endWidth: 420 } });
    expect(drawn.paper).toMatchObject({ width: '100%', height: '', maxHeight: '700px' });
  });

  it('is the end panel from 900dp, at the width given, full height and square', () => {
    const drawn = drawnAt(900, 800, { options: { topOffset: 40, endWidth: 420 } });
    expect(drawn.overlay).toMatchObject({ alignItems: 'flex-end', paddingTop: '40px' });
    expect(drawn.paper).toMatchObject({ width: '420px', maxWidth: '100%', height: '100%', borderTopLeftRadius: '0px', borderTopRightRadius: '0px' });
  });

  it('is as wide as its content at the end when no width is given', () => {
    expect(drawnAt(900, 800).paper.width).toBe('');
  });

  it('stands on the page ground, not on the paper’s colour', () => {
    setWindow(390, 800);
    render(<UiProvider theme={{ palette: { background: { default: '#fbf7f0', paper: '#ffffff' } } }}>{dialog()}</UiProvider>);
    expect(paper()).toHaveStyle({ backgroundColor: 'rgb(251, 247, 240)' });
  });

  it.each([
    ['the sheet', 390, '16px'],
    ['the end panel', 900, '0px'],
  ])('draws the pulse ring of %s with its corners and a square foot', (_, width, top) => {
    drawnAt(width, 800, { pulse: true });
    expect(screen.getByTestId('d-pulse')).toHaveStyle({
      borderTopLeftRadius: top,
      borderTopRightRadius: top,
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
    });
  });

  it('keeps what the variant draws on the paper', () => {
    expect(drawnAt(390, 800, { variant: 'glass' }).paper).toMatchObject({
      borderTopWidth: '1px',
      borderTopColor: 'rgba(99, 102, 241, 0.2)',
    });
  });

  it('pads both sides and the foot of a sheet in landscape, with the close button inside', () => {
    const drawn = drawnAt(844, 390, { insets: LANDSCAPE });
    expect(SIDES(drawn.paper)).toEqual(['0px', '59px', '21px', '59px']);
    expect(drawn.overlay).toMatchObject({ paddingTop: '0px', paddingLeft: '0px' });
    expect(paper().contains(screen.getByTestId('d-close'))).toBe(true);
  });

  it('pads the full screen in landscape the same, under 390dp', () => {
    expect(SIDES(drawnAt(389, 700, { insets: LANDSCAPE }).paper)).toEqual(['0px', '59px', '21px', '59px']);
  });

  it('keeps the end panel off both side insets and the foot one', () => {
    const drawn = drawnAt(932, 430, { insets: LANDSCAPE });
    expect(drawn.overlay.paddingLeft).toBe('59px');
    expect(SIDES(drawn.paper)).toEqual(['0px', '59px', '21px', '0px']);
    expect(paper().contains(screen.getByTestId('d-close'))).toBe(true);
  });

  it('stands below the top inset, or the offset where that is larger', () => {
    const drawn = drawnAt(390, 844, { insets: PORTRAIT });
    expect(drawn.overlay.paddingTop).toBe('47px');
    expect(SIDES(drawn.paper)).toEqual(['0px', '0px', '34px', '0px']);
    drawn.view.unmount();
    expect(drawnAt(390, 844, { insets: PORTRAIT, options: { topOffset: 100 } }).overlay.paddingTop).toBe('100px');
  });

  it('caps the sheet under the top inset where that is less than 90%', () => {
    expect(drawnAt(390, 400, { insets: PORTRAIT }).paper.maxHeight).toBe('353px');
  });

  it('lets a caller’s style keep its own padding', () => {
    const drawn = drawnAt(390, 844, { insets: PORTRAIT, style: { paddingBottom: 8 } });
    expect(drawn.paper.paddingBottom).toBe('8px');
    drawn.view.unmount();
    expect(drawnAt(390, 844, { style: { padding: 12 } }).paper).toMatchObject({ paddingLeft: '12px', paddingRight: '12px' });
  });

  it('closes on the veil as before, and not when persistent', () => {
    const onClose = vi.fn();
    const drawn = drawnAt(1280, 800, { onClose });
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
    drawn.view.unmount();
    render(dialog({ onClose, persistent: true }));
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves a side-panel its own shape, at the panel and at the sheet', () => {
    const wide = drawnAt(1280, 800, { variant: 'side-panel', size: 'xs', options: { endWidth: 700, topOffset: 40 } });
    expect(wide.paper.width).toBe('400px');
    wide.view.unmount();
    expect(drawnAt(390, 800, { variant: 'side-panel', options: { topOffset: 40 } }).overlay.paddingTop).not.toBe('40px');
  });

  it('leaves a drawer its own shape', () => {
    const drawn = drawnAt(389, 800, { variant: 'drawer', options: { topOffset: 40 } });
    expect(drawn.paper.width).toBe('800px');
    expect(drawn.overlay.paddingTop).not.toBe('40px');
  });

  describe('with the keyboard up', () => {
    let device: Phone;
    beforeEach(() => {
      device = phone();
    });
    afterEach(() => {
      device.undo();
    });

    it('lifts the paper with no margin of its own, under the top inset and with no foot inset twice', async () => {
      render(dialog({ insets: PORTRAIT }));
      const box = overlay();
      expect(paper()).toHaveStyle({ paddingBottom: '34px' });
      await device.layOut(box, { height: 844 });
      device.showKeyboard();
      await waitFor(() => expect(box).toHaveStyle({ paddingBottom: '340px' }));
      expect(box).toHaveStyle({ paddingTop: '47px' });
      expect(getComputedStyle(paper()).paddingBottom).toBe('0px');
      expect(getComputedStyle(paper()).flexShrink).toBe('1');
    });
  });
});
