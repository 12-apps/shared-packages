import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dialogKeyboardLift, dialogLook } from './Dialog.look.native';
import { Dialog } from './Dialog.native';
import { placeByWidth } from './Dialog.placement.native';
import { DialogContent } from './DialogParts.native';
import { pressWithMouse } from '../../../__tests__/press.native';
import { createUiTheme } from '../../../tokens/theme';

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

const theme = createUiTheme();
const look = dialogLook(theme, { variant: 'default', size: 'md', borderRadius: 'lg', glass: false, glow: false, pulse: false });
const at = (width: number, height = 800, topOffset = 40, endWidth?: number) =>
  placeByWidth({ topOffset, endWidth })(theme, look, { width, height });

describe('Dialog placeByWidth (native)', () => {
  it('is the screen below the offset under 390dp, square, on the page ground', () => {
    const { overlay, paper, radius } = at(389);
    expect(overlay).toMatchObject({ paddingTop: 40, justifyContent: 'flex-end' });
    expect(paper).toMatchObject({ width: '100%', height: '100%', borderRadius: 0 });
    expect(paper.backgroundColor).toBe(theme.palette.background.default);
    expect(radius).toBe(0);
  });

  it('is a sheet from 390dp, 90% of the window at most, rounded at the top', () => {
    const { paper, radius } = at(390);
    expect(paper.height).toBeUndefined();
    expect(paper.maxHeight).toBe(720);
    expect(paper).toMatchObject({ borderRadius: look.radius, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 });
    expect(radius).toBe(look.radius);
  });

  it('gives way to the offset where 90% would reach past it', () => {
    expect(at(899, 800, 100).paper.maxHeight).toBe(700);
  });

  it('is the end panel from 900dp, full height and square', () => {
    const { overlay, paper } = at(900, 800, 40, 420);
    expect(overlay).toMatchObject({ alignItems: 'flex-end', paddingTop: 40 });
    expect(paper).toMatchObject({ width: 420, maxWidth: '100%', height: '100%', borderRadius: 0 });
    expect(at(900).paper.width).toBeUndefined();
  });

  it('draws the placed paper in the Dialog, and closes as before', () => {
    setWindow(1280, 800);
    const onClose = vi.fn();
    render(
      <Dialog open dataTestId="d" onClose={onClose} placement={placeByWidth({ endWidth: 420 })}>
        <DialogContent>body</DialogContent>
      </Dialog>,
    );
    const style = getComputedStyle(screen.getByTestId('d'));
    expect(style.width).toBe('420px');
    expect(style.height).toBe('100%');
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves a side-panel its own shape', () => {
    setWindow(1280, 800);
    render(
      <Dialog open variant="side-panel" size="xs" dataTestId="d" placement={placeByWidth({ endWidth: 700 })}>
        <DialogContent>body</DialogContent>
      </Dialog>,
    );
    expect(getComputedStyle(screen.getByTestId('d')).width).toBe('400px');
  });

  it('lifts a placed paper over the keyboard with no margin of its own', () => {
    expect(dialogKeyboardLift(theme, 'sheet', 300)).toEqual({ paddingBottom: 300 });
  });
});
