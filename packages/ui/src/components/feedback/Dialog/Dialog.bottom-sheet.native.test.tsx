import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, StyleSheet, type EmitterSubscription, type KeyboardEvent, type ViewStyle } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DialogSize } from './Dialog.base';
import { dialogKeyboardLift, dialogLook, padsBottom, type DialogLookArgs } from './Dialog.look.native';
import { DIALOG_MAX_WIDTH, DIALOG_PHONE_BELOW_PX } from './Dialog.metrics';
import { Dialog } from './Dialog.native';
import { DialogContent } from './DialogParts.native';
import { createUiTheme } from '../../../tokens/theme';

/**
 * `variant="bottom-sheet"` ON NATIVE (FUT-4807): below 600dp it is flush with
 * the side and bottom edges and pads the bottom safe area inside its paper; from
 * 600dp it is the inset card. react-native-web takes the window from
 * `documentElement.clientWidth`, which jsdom leaves at 0.
 */
const theme = createUiTheme();
const SIZES: DialogSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];
const insets = { top: 47, right: 0, bottom: 34, left: 0 };

function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

const LOOK: DialogLookArgs = { variant: 'bottom-sheet', size: 'xs', borderRadius: 'lg', glass: false, glow: false, pulse: false };

function look(over: Partial<DialogLookArgs> = {}): ReturnType<typeof dialogLook> {
  return dialogLook(theme, { ...LOOK, ...over });
}

function sheet(props: Partial<React.ComponentProps<typeof Dialog>> = {}): React.JSX.Element {
  return (
    <Dialog open variant="bottom-sheet" size="xs" dataTestId="sheet" {...props}>
      <DialogContent>corpo</DialogContent>
    </Dialog>
  );
}

const paper = (): HTMLElement => screen.getByTestId('sheet');
const overlay = (): HTMLElement => paper().parentElement as HTMLElement;

afterEach(() => {
  setWindowWidth(0);
  vi.restoreAllMocks();
});

describe('Dialog variant="bottom-sheet" (native) on a phone', () => {
  it.each(SIZES)('is flush and full width at size %s, rounded at the top only', (size) => {
    setWindowWidth(390);
    render(sheet({ size }));
    expect(paper()).toHaveStyle({
      width: '100%',
      borderTopLeftRadius: '16px',
      borderTopRightRadius: '16px',
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
      paddingBottom: '0px',
    });
    expect(paper().style.maxWidth).toBe('');
    expect(overlay()).toHaveStyle({ justifyContent: 'flex-end', paddingTop: '16px' });
    expect(overlay().style.paddingBottom).toBe('');
    expect(overlay().style.paddingLeft).toBe('');
  });

  it('turns at exactly 600: 599 is flush, 600 the inset card with its size and corners', () => {
    setWindowWidth(DIALOG_PHONE_BELOW_PX - 1);
    const { unmount } = render(sheet());
    expect(paper()).toHaveStyle({ borderBottomLeftRadius: '0px' });
    unmount();

    setWindowWidth(DIALOG_PHONE_BELOW_PX);
    render(sheet());
    expect(paper()).toHaveStyle({ maxWidth: `${DIALOG_MAX_WIDTH.xs}px`, borderBottomLeftRadius: '16px' });
    expect(overlay()).toHaveStyle({ paddingBottom: '16px', paddingLeft: '16px', justifyContent: 'flex-end' });
  });

  it('pads the bottom safe area inside the paper, never on the overlay', () => {
    setWindowWidth(390);
    render(<SafeAreaInsetsContext.Provider value={insets}>{sheet()}</SafeAreaInsetsContext.Provider>);
    expect(paper()).toHaveStyle({ paddingBottom: '34px' });
    expect(overlay().style.paddingBottom).toBe('');
  });

  it('leaves the inset card alone by the safe area', () => {
    setWindowWidth(800);
    render(<SafeAreaInsetsContext.Provider value={insets}>{sheet()}</SafeAreaInsetsContext.Provider>);
    expect(paper().style.paddingBottom).toBe('');
  });

  it('lets the caller\'s style win: maxHeight, top corners and padding', () => {
    setWindowWidth(390);
    render(
      <SafeAreaInsetsContext.Provider value={insets}>
        {sheet({ style: { maxHeight: '50%', borderTopLeftRadius: 4, paddingBottom: 8 } })}
      </SafeAreaInsetsContext.Provider>,
    );
    expect(paper()).toHaveStyle({ maxHeight: '50%', borderTopLeftRadius: '4px', paddingBottom: '8px' });
  });

  it.each<[string, React.ComponentProps<typeof Dialog>['style']]>([
    ['an object', { borderRadius: 24 }],
    ['an array', [{ borderRadius: 24 }, { padding: 12 }]],
    ['a StyleSheet entry', StyleSheet.create({ paper: { borderRadius: 24 } }).paper],
  ])('lets the caller\'s borderRadius shorthand round the top, as %s', (_form, style) => {
    setWindowWidth(390);
    render(sheet({ style }));
    expect(paper()).toHaveStyle({
      borderTopLeftRadius: '24px',
      borderTopRightRadius: '24px',
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
    });
  });

  it.each([
    [undefined, '16px'],
    [{ borderRadius: 24 }, '24px'],
  ])('rounds the side-panel sheet\'s top, and only its top, under the style %o', (style, top) => {
    setWindowWidth(390);
    render(sheet({ variant: 'side-panel', style }));
    expect(paper()).toHaveStyle({
      borderTopLeftRadius: top,
      borderTopRightRadius: top,
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
    });
  });

  it.each<[string, ViewStyle]>([
    ['padding', { padding: 12 }],
    ['paddingVertical', { paddingVertical: 12 }],
    ['paddingBottom', { paddingBottom: 12 }],
    ['paddingBlock', { paddingBlock: 12 }],
    ['paddingBlockEnd', { paddingBlockEnd: 12 }],
  ])('adds no safe area under a caller\'s %s', (_key, style) => {
    setWindowWidth(390);
    render(<SafeAreaInsetsContext.Provider value={insets}>{sheet({ style: [style] })}</SafeAreaInsetsContext.Provider>);
    expect(paper().style.paddingBottom).not.toBe('34px');
    expect(dialogLook(theme, { ...LOOK, phone: true }).paper).not.toHaveProperty('paddingBottom');
  });

  it('counts a caller\'s 0 as bottom padding, and an undefined or top padding as none', () => {
    setWindowWidth(390);
    const padded = (style: ViewStyle): string => {
      const view = render(<SafeAreaInsetsContext.Provider value={insets}>{sheet({ style })}</SafeAreaInsetsContext.Provider>);
      const foot = paper().style.paddingBottom;
      view.unmount();
      return foot;
    };
    expect(padded({ paddingBottom: 0 })).toBe('0px');
    expect(padded({ paddingBottom: undefined })).toBe('34px');
    expect(padded({ paddingTop: 12, paddingHorizontal: 12 })).toBe('34px');
  });

  it('follows the caller\'s borderRadius="xl": 24 on the top below 600, on all four from 600', () => {
    setWindowWidth(390);
    const { unmount } = render(sheet({ borderRadius: 'xl' }));
    expect(paper()).toHaveStyle({
      borderTopLeftRadius: '24px',
      borderTopRightRadius: '24px',
      borderBottomLeftRadius: '0px',
      borderBottomRightRadius: '0px',
    });
    unmount();

    setWindowWidth(DIALOG_PHONE_BELOW_PX);
    render(sheet({ borderRadius: 'xl' }));
    expect(paper()).toHaveStyle({
      borderTopLeftRadius: '24px',
      borderTopRightRadius: '24px',
      borderBottomLeftRadius: '24px',
      borderBottomRightRadius: '24px',
    });
  });

  it.each([
    ['bottom-sheet', '0px'],
    ['side-panel', '0px'],
    ['default', '16px'],
  ] as const)('draws the pulse ring of %s with a %s foot', (variant, foot) => {
    setWindowWidth(390);
    render(sheet({ variant, pulse: true }));
    expect(screen.getByTestId('sheet-pulse')).toHaveStyle({
      borderTopLeftRadius: '16px',
      borderBottomLeftRadius: foot,
      borderBottomRightRadius: foot,
    });
  });

  it('centres a flush sheet the caller narrows', () => {
    setWindowWidth(390);
    render(sheet({ style: { maxWidth: 300 } }));
    expect(overlay()).toHaveStyle({ alignItems: 'center' });
  });

  it('keeps the glass surface when flush', () => {
    const glass = look({ glass: true, phone: true }).paper;
    expect(glass.borderWidth).toBe(1);
    expect(glass.borderBottomLeftRadius).toBe(0);
  });

  it('adds no margin to the keyboard lift when flush, 16 on the inset card', () => {
    expect(dialogKeyboardLift(theme, 'bottom-sheet', 240, true)).toEqual({ paddingBottom: 240 });
    expect(dialogKeyboardLift(theme, 'bottom-sheet', 240, false)).toEqual({ paddingBottom: 256 });
    expect(dialogKeyboardLift(theme, 'bottom-sheet', 0, true)).toBeNull();
    expect(dialogKeyboardLift(theme, 'default', 240, true)).toEqual({ paddingBottom: 256 });
  });

  it('leaves every other variant alone on a phone', () => {
    for (const variant of ['default', 'glass', 'fullscreen', 'drawer', 'sheet'] as const) {
      expect(look({ variant, phone: true, safeBottom: 34 })).toEqual(look({ variant }));
    }
  });
});

describe('Dialog variant="bottom-sheet" (native) under the soft keyboard', () => {
  const WINDOW = 640;
  const KEYBOARD = 300;
  type KeyboardListener = (event: KeyboardEvent) => void;
  const listeners = new Map<string, KeyboardListener>();
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    listeners.clear();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
    });
  });

  it('lifts by the overlap alone and drops the safe area the keyboard covers', async () => {
    const observers: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(notify: ResizeObserverCallback) {
          observers.push(notify);
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    setWindowWidth(390);
    render(<SafeAreaInsetsContext.Provider value={insets}>{sheet()}</SafeAreaInsetsContext.Provider>);
    const box = overlay();
    Object.defineProperty(box, 'offsetHeight', { configurable: true, value: WINDOW });
    act(() => {
      for (const notify of observers) {
        notify([{ target: box } as unknown as ResizeObserverEntry], {} as ResizeObserver);
      }
    });
    act(() => {
      const endCoordinates = { screenX: 0, screenY: WINDOW - KEYBOARD, width: 390, height: KEYBOARD };
      listeners.get('keyboardDidShow')?.({ endCoordinates } as KeyboardEvent);
    });
    await waitFor(() => expect(box).toHaveStyle({ paddingBottom: `${KEYBOARD}px` }));
    expect(paper()).toHaveStyle({ paddingBottom: '0px' });
  });
});

// react-native-web lets a later `padding` replace `paddingBottom`, so the DOM
// cannot show what a device's layout does with these keys: ask the reader itself.
describe('padsBottom, on a caller\'s style', () => {
  const keys = ['padding', 'paddingVertical', 'paddingBottom', 'paddingBlock', 'paddingBlockEnd'] as const;

  it.each(keys.flatMap((key) => [[key, 12], [key, 0]] as const))('counts %s: %i', (key, value) => {
    expect(padsBottom({ [key]: value })).toBe(true);
  });

  it.each([undefined, { paddingBottom: undefined }, { paddingTop: 12 }])('counts no bottom padding in %o', (style) => {
    expect(padsBottom(style)).toBe(false);
  });
});
