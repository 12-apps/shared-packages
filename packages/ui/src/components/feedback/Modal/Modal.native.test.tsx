import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Dimensions, Keyboard, Text as RNText, TextInput, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Modal, ModalContent } from './Modal.native';
import {
  modalBackdrop,
  modalContentPadding,
  modalLook,
  modalRadius,
  modalTextStyle,
  modalWidth,
  type ModalLookArgs,
  type ModalWindow,
} from './Modal.look.native';
import { MODAL_WIDTH_PX } from './Modal.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha, blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { BLACK, type UiShadow } from '../../../tokens/shadow';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web, so React Native's `Modal` becomes the
 * `[role="dialog"]` overlay the shared stories query. What is asserted is the
 * NUMBERS — the ones `Modal.styles.ts` derives its CSS from — and the routes
 * out: the backdrop, Escape (Android's Back on a device) and `persistent`.
 */
const theme = createUiTheme();

const PHONE: ModalWindow = { width: 390, height: 844, keyboardOverlap: 0 };

function look(over: Partial<ModalLookArgs> = {}, win: ModalWindow = PHONE): ReturnType<typeof modalLook> {
  return modalLook(
    theme,
    { variant: 'center', size: 'md', borderRadius: 'lg', glass: false, gradient: false, glow: false, pulse: false, ...over },
    win,
  );
}

const shadows = (style: { boxShadow?: unknown }): UiShadow[] => style.boxShadow as UiShadow[];

describe('Modal (native)', () => {
  it('renders nothing until it is open, then a dialog with its panel and backdrop', () => {
    const { rerender } = render(
      <Modal open={false} dataTestId="m">
        <ModalContent>corpo</ModalContent>
      </Modal>,
    );
    // Counted rather than asserted absent: the modal was never mounted.
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
    expect(screen.queryAllByTestId('m')).toHaveLength(0);

    rerender(
      <Modal open dataTestId="m">
        <ModalContent dataTestId="m-body">corpo</ModalContent>
      </Modal>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('m')).toBeInTheDocument();
    expect(screen.getByTestId('m-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('m-body')).toHaveTextContent('corpo');
  });

  it('names its parts as the web does when no test id is given', () => {
    render(
      <Modal open>
        <ModalContent>corpo</ModalContent>
      </Modal>,
    );
    expect(screen.getByTestId('modal')).toBeInTheDocument();
    expect(screen.getByTestId('modal-backdrop')).toBeInTheDocument();
    expect(screen.getByTestId('modal-content')).toHaveTextContent('corpo');
  });

  it('hands the accessibility props to the dialog, as the keyboard story asks', () => {
    render(
      <Modal open aria-labelledby="titulo" aria-modal role="dialog">
        <RNText nativeID="titulo">Título</RNText>
      </Modal>,
    );
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-labelledby', 'titulo');
  });

  it('is a dialog from its first render, before React Native\'s Modal is shown', () => {
    // An animated modal is shown (`onShow`) only once its animation ends, which
    // never happens here: the panel is the dialog until then, with its name.
    render(
      <Modal open animationType="fade" aria-labelledby="titulo" dataTestId="m">
        <RNText nativeID="titulo">Título</RNText>
      </Modal>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBe(screen.getByTestId('m'));
    expect(dialog).toHaveAttribute('aria-labelledby', 'titulo');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('hands the dialog role to React Native\'s Modal once shown, so there is only ever one', () => {
    render(
      <Modal open aria-labelledby="titulo" dataTestId="m">
        <RNText nativeID="titulo">Título</RNText>
      </Modal>,
    );
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-labelledby', 'titulo');
  });

  it('passes React Native\'s onShow on to the caller, once, with what it was given', async () => {
    // react-native-web calls `onShow` with no event; a device hands a native
    // event. Either way the caller gets exactly what React Native gave.
    const onShow = vi.fn();
    render(
      <Modal open onShow={onShow} dataTestId="m">
        corpo
      </Modal>,
    );
    await waitFor(() => expect(onShow).toHaveBeenCalledTimes(1));
    expect(onShow).toHaveBeenCalledWith(undefined);
  });

  it('makes the panel the dialog again when an animated modal is closed and reopened', async () => {
    // Shown and closed with no animation (`onShow` fires; jsdom never ends a
    // fade, so an animated close would never unmount), then reopened
    // animated: `onShow` does not fire again here, so the panel must be the
    // dialog once more, with its name.
    const ui = (open: boolean, animationType: 'none' | 'fade'): React.ReactElement => (
      <Modal open={open} animationType={animationType} aria-labelledby="titulo" dataTestId="m">
        <RNText nativeID="titulo">Título</RNText>
      </Modal>
    );
    const { rerender } = render(ui(true, 'none'));
    await waitFor(() => expect(screen.getByTestId('m')).not.toHaveAttribute('role'));
    rerender(ui(false, 'none'));
    await waitFor(() => expect(screen.queryByTestId('m')).toBeNull());
    rerender(ui(true, 'fade'));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBe(screen.getByTestId('m'));
    expect(dialog).toHaveAttribute('aria-labelledby', 'titulo');
  });

  it('puts the focus on the panel when it opens, so Enter does not close it', async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} dataTestId="m">
        corpo
      </Modal>,
    );
    const panel = screen.getByTestId('m');
    await waitFor(() => expect(document.activeElement).toBe(panel));
    expect(screen.getByTestId('m-backdrop')).not.toBe(document.activeElement);

    fireEvent.keyDown(document.activeElement as Element, { key: 'Enter', code: 'Enter' });
    fireEvent.keyUp(document.activeElement as Element, { key: 'Enter', code: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes on Escape unless persistent', () => {
    // React Native routes Escape (and Android's Back) through `onRequestClose`;
    // react-native-web listens for `keyup` on the document.
    const onClose = vi.fn();
    const { unmount } = render(
      <Modal open onClose={onClose} dataTestId="plain">
        corpo
      </Modal>,
    );
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();

    const onCloseFirm = vi.fn();
    render(
      <Modal open persistent onClose={onCloseFirm} dataTestId="firm">
        corpo
      </Modal>,
    );
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onCloseFirm).not.toHaveBeenCalled();
  });

  describe('Escape before React Native\'s Modal is shown (FUT-8469)', () => {
    // The panel is the dialog from the first render, but react-native-web's
    // Escape listener ignores keys until `onShow` has made the modal active,
    // one scheduler task later on a browser. An animated modal is never shown
    // in jsdom, which holds that gap open for as long as the test needs.
    const escape = (): void => {
      fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    };

    it('closes on an Escape pressed while it is already the dialog but not yet shown', () => {
      const onClose = vi.fn();
      render(
        <Modal open animationType="fade" onClose={onClose} aria-label="Aviso" dataTestId="m">
          corpo
        </Modal>,
      );
      expect(screen.getByRole('dialog', { name: 'Aviso' })).toBe(screen.getByTestId('m'));
      escape();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on that Escape after a close and a reopen, as the harness drives it', async () => {
      const onClose = vi.fn();
      const ui = (open: boolean, animationType: 'none' | 'fade'): React.ReactElement => (
        <Modal open={open} animationType={animationType} onClose={onClose} aria-label="Aviso" dataTestId="m">
          corpo
        </Modal>
      );
      const { rerender } = render(ui(true, 'none'));
      await waitFor(() => expect(screen.getByTestId('m')).not.toHaveAttribute('role'));
      rerender(ui(false, 'none'));
      await waitFor(() => expect(screen.queryByTestId('m')).toBeNull());
      rerender(ui(true, 'fade'));
      expect(screen.getByRole('dialog', { name: 'Aviso' })).toBe(screen.getByTestId('m'));
      escape();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps a persistent modal open, and the Escape away from the modal under it', async () => {
      const onUnder = vi.fn();
      const onFirm = vi.fn();
      const ui = (firmOpen: boolean): React.ReactElement => (
        <>
          <Modal open onClose={onUnder} dataTestId="under">
            fundo
          </Modal>
          <Modal open={firmOpen} persistent animationType="fade" onClose={onFirm} dataTestId="firm">
            corpo
          </Modal>
        </>
      );
      const { rerender } = render(ui(false));
      await waitFor(() => expect(screen.getByTestId('under')).not.toHaveAttribute('role'));
      rerender(ui(true));
      escape();
      expect(onFirm).not.toHaveBeenCalled();
      expect(onUnder).not.toHaveBeenCalled();
    });

    it('closes the opening modal alone, not the one already shown under it', async () => {
      const onUnder = vi.fn();
      const onTop = vi.fn();
      const ui = (topOpen: boolean): React.ReactElement => (
        <>
          <Modal open onClose={onUnder} dataTestId="under">
            fundo
          </Modal>
          <Modal open={topOpen} animationType="fade" onClose={onTop} dataTestId="top">
            corpo
          </Modal>
        </>
      );
      const { rerender } = render(ui(false));
      await waitFor(() => expect(screen.getByTestId('under')).not.toHaveAttribute('role'));
      rerender(ui(true));
      escape();
      expect(onTop).toHaveBeenCalledTimes(1);
      expect(onUnder).not.toHaveBeenCalled();
    });

    it('closes the top one alone when two open in the same commit', () => {
      const onUnder = vi.fn();
      const onTop = vi.fn();
      render(
        <>
          <Modal open animationType="fade" onClose={onUnder} dataTestId="under">
            fundo
          </Modal>
          <Modal open animationType="fade" onClose={onTop} dataTestId="top">
            corpo
          </Modal>
        </>,
      );
      escape();
      expect(onTop).toHaveBeenCalledTimes(1);
      expect(onUnder).not.toHaveBeenCalled();
    });

    it('leaves the Escape to a top modal already shown over one still opening', async () => {
      const onUnder = vi.fn();
      const onTop = vi.fn();
      render(
        <>
          <Modal open animationType="fade" onClose={onUnder} dataTestId="under">
            fundo
          </Modal>
          <Modal open onClose={onTop} dataTestId="top">
            corpo
          </Modal>
        </>,
      );
      await waitFor(() => expect(screen.getByTestId('top')).not.toHaveAttribute('role'));
      escape();
      expect(onTop).toHaveBeenCalledTimes(1);
      expect(onUnder).not.toHaveBeenCalled();
    });

    it('hands the Escape to the one under when the top unmounts before it is shown', () => {
      const onUnder = vi.fn();
      const onTop = vi.fn();
      const ui = (withTop: boolean): React.ReactElement => (
        <>
          <Modal open animationType="fade" onClose={onUnder} dataTestId="under">
            fundo
          </Modal>
          {withTop ? (
            <Modal open animationType="fade" onClose={onTop} dataTestId="top">
              corpo
            </Modal>
          ) : null}
        </>
      );
      const { rerender } = render(ui(true));
      rerender(ui(false));
      escape();
      expect(onTop).not.toHaveBeenCalled();
      expect(onUnder).toHaveBeenCalledTimes(1);
    });

    it('closes once, not twice, when Escape comes after it is shown', async () => {
      const onClose = vi.fn();
      render(
        <Modal open onClose={onClose} dataTestId="m">
          corpo
        </Modal>,
      );
      await waitFor(() => expect(screen.getByTestId('m')).not.toHaveAttribute('role'));
      escape();
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it.each(['center', 'top', 'bottom', 'glass'] as const)('closes %s on a backdrop press unless persistent', (variant) => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open variant={variant} onClose={onClose} dataTestId="m">
        corpo
      </Modal>,
    );
    fireEvent.click(screen.getByTestId('m-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Modal open variant={variant} persistent onClose={onClose} dataTestId="m">
        corpo
      </Modal>,
    );
    fireEvent.click(screen.getByTestId('m-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sets raw text in a Text, and lets the caller style the panel', () => {
    render(
      <Modal open dataTestId="m" style={{ padding: 8 }}>
        solto
      </Modal>,
    );
    expect(screen.getByTestId('m')).toHaveTextContent('solto');
    expect(screen.getByTestId('m')).toHaveStyle({ padding: '8px' });
  });

  it('draws the pulse ring only when asked', () => {
    const { rerender } = render(<Modal open dataTestId="m">x</Modal>);
    expect(screen.queryAllByTestId('m-pulse')).toHaveLength(0);
    rerender(<Modal open pulse dataTestId="m">x</Modal>);
    expect(screen.getByTestId('m-pulse')).toBeInTheDocument();
  });

  it('reads the provider theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <Modal open dataTestId="dark">
          x
        </Modal>
      </UiProvider>,
    );
    expect(screen.getByTestId('dark')).toHaveStyle({ backgroundColor: 'rgb(18, 18, 18)' });
  });
});

describe('Modal (native) look', () => {
  it('sizes the panel by the web\'s px, capped at 90% of the window', () => {
    expect(modalWidth('md', 1280)).toBe(MODAL_WIDTH_PX.md);
    expect(modalWidth('xs', 320)).toBe(288);
    expect(modalWidth('md', 390)).toBe(351);
    expect(look({ size: 'xl' }, { width: 1440, height: 900, keyboardOverlap: 0 }).panel.width).toBe(960);
  });

  it('centres center and glass at most 90% tall; top and bottom stand 10% in, at most 80% tall', () => {
    for (const variant of ['center', 'glass'] as const) {
      const l = look({ variant });
      expect(l.overlay).toMatchObject({ flex: 1, alignItems: 'center', justifyContent: 'center' });
      expect(l.panel.maxHeight).toBeCloseTo(844 * 0.9);
    }
    const top = look({ variant: 'top' });
    expect(top.overlay).toMatchObject({ justifyContent: 'flex-start', paddingTop: 84.4 });
    expect(top.panel.maxHeight).toBeCloseTo(844 * 0.8);
    const bottom = look({ variant: 'bottom' });
    expect(bottom.overlay).toMatchObject({ justifyContent: 'flex-end', paddingBottom: 84.4 });
    expect(bottom.panel.maxHeight).toBeCloseTo(844 * 0.8);
  });

  it('gives up the part of the window the keyboard covers, and never goes negative', () => {
    const win = { ...PHONE, keyboardOverlap: 300 };
    const center = look({ variant: 'center' }, win);
    expect(center.overlay.paddingBottom).toBe(300);
    expect(center.panel.maxHeight).toBe(844 - 300);
    const bottom = look({ variant: 'bottom' }, win);
    expect(bottom.overlay.paddingBottom).toBeCloseTo(84.4 + 300);
    expect(bottom.panel.maxHeight).toBeCloseTo(844 - 84.4 - 300);
    expect(look({ variant: 'top' }, { ...PHONE, keyboardOverlap: 2000 }).panel.maxHeight).toBe(0);
  });

  it('rounds by the named radius in spacing units, and none is square', () => {
    expect(modalRadius(theme, 'none')).toBe(0);
    expect(modalRadius(theme, 'sm')).toBe(4);
    expect(modalRadius(theme, 'lg')).toBe(16);
    expect(modalRadius(theme, 'xl')).toBe(24);
    expect(look({ borderRadius: 'md' }).panel.borderRadius).toBe(8);
  });

  it('paints the plain panel on paper at elevation 8, clipping its children', () => {
    const { panel } = look();
    expect(panel.backgroundColor).toBe(theme.palette.background.paper);
    expect(panel.boxShadow).toBe(ELEVATION_SHADOWS[8]);
    expect(panel.overflow).toBe('hidden');
    expect(panel.borderWidth).toBeUndefined();
  });

  it('paints glass as opaque paper inside a primary hairline, dropped 8 over 32', () => {
    const { panel } = look({ glass: true });
    // No backdrop blur on native: the 0.1 wash would let the page read through the text.
    expect(panel.backgroundColor).toBe(alpha(theme.palette.background.paper, 1));
    expect(panel).toMatchObject({ borderWidth: 1, borderColor: alpha(theme.palette.primary.main, 0.2) });
    expect(shadows(panel)).toEqual([
      { offsetX: 0, offsetY: 8, blurRadius: 32, spreadDistance: 0, color: alpha(BLACK, 0.1) },
    ]);
  });

  it('lets glow\'s halo win over glass, as the web\'s order does, and stops clipping', () => {
    const { panel } = look({ glass: true, glow: true });
    expect(shadows(panel)).toEqual([
      { offsetX: 0, offsetY: 0, blurRadius: 40, spreadDistance: 0, color: alpha(theme.palette.primary.main, 0.3) },
    ]);
    expect(panel.overflow).toBe('visible');
    expect(look({ pulse: true }).panel.overflow).toBe('visible');
  });

  it('paints gradient as the first stop of the web\'s wash, laid opaque on the paper', () => {
    expect(look({ gradient: true }).panel.backgroundColor).toBe(
      blend(theme.palette.background.paper, theme.palette.primary.main, 0.1),
    );
  });

  it('keeps its own text at 4.5:1 or more on every fill, light and dark, hiding the page behind', () => {
    for (const mode of ['light', 'dark'] as const) {
      const themed = createUiTheme({ mode });
      for (const flags of [{}, { glass: true }, { gradient: true }, { glass: true, gradient: true }]) {
        const { panel } = modalLook(
          themed,
          { variant: 'center', size: 'md', borderRadius: 'lg', glass: false, gradient: false, glow: false, pulse: false, ...flags },
          PHONE,
        );
        const fill = String(panel.backgroundColor);
        // Opaque: nothing behind the panel reaches its text.
        expect(decomposeColor(fill).values[3] ?? 1).toBe(1);
        expect(getContrastRatio(String(modalTextStyle(themed).color), fill)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('darkens the scrim to half, or a fifth for glass', () => {
    expect(modalBackdrop(false)).toEqual({ backgroundColor: alpha(BLACK, 0.5) });
    expect(modalBackdrop(true)).toEqual({ backgroundColor: alpha(BLACK, 0.2) });
  });

  it('insets ModalContent by spacing units, a CSS length, or 3 units', () => {
    expect(modalContentPadding(theme, undefined, 3)).toBe(24);
    expect(modalContentPadding(theme, 2, 3)).toBe(16);
    expect(modalContentPadding(theme, '20px', 3)).toBe(20);
    expect(modalContentPadding(theme, '1rem', 3)).toBe(16);
    render(<ModalContent padding={1}>x</ModalContent>);
    expect(screen.getByTestId('modal-content')).toHaveStyle({ padding: '8px' });
  });
});

/**
 * The soft keyboard, through the same two pipes a device uses: `Keyboard`'s
 * events and the overlay's `onLayout`, which react-native-web measures from a
 * ResizeObserver — supplied here, since jsdom lays nothing out.
 */
describe('Modal (native) under the soft keyboard', () => {
  const KEYBOARD = 300;

  type KeyboardListener = (event: KeyboardEvent) => void;
  const keyboardListeners = new Map<string, KeyboardListener>();
  // Each test reads the callback of the observer its own render made, so no
  // state outlives a test.
  const LayoutObserver = vi.fn(function LayoutObserver(_notify: ResizeObserverCallback) {
    return { observe: (): void => {}, unobserve: (): void => {}, disconnect: (): void => {} };
  });
  const notifyLayout = (target: HTMLElement): void => {
    const notify = LayoutObserver.mock.calls.at(-1)?.[0];
    notify?.([{ target } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  };

  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    // jsdom lays nothing out, so react-native-web reads a 0-tall window: give it a phone's.
    vi.spyOn(Dimensions, 'get').mockReturnValue({ width: PHONE.width, height: PHONE.height, scale: 1, fontScale: 1 });
    LayoutObserver.mockClear();
    keyboardListeners.clear();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      keyboardListeners.set(name, listener);
      return { remove: () => keyboardListeners.delete(name) } as unknown as EmitterSubscription;
    });
  });

  afterEach(() => {
    vi.mocked(Keyboard.addListener).mockRestore();
    vi.mocked(Dimensions.get).mockRestore();
  });

  it('lifts a field in the panel above the keyboard, and lets it back down', async () => {
    const { height } = PHONE;
    render(
      <Modal open variant="bottom" dataTestId="m">
        <ModalContent>
          <TextInput testID="campo" />
        </ModalContent>
      </Modal>,
    );
    const overlay = screen.getByTestId('m').parentElement as HTMLElement;
    Object.defineProperty(overlay, 'offsetHeight', { configurable: true, value: height });
    act(() => {
      notifyLayout(overlay);
    });
    const edge = height * 0.1;
    const paddingBottom = (): number => parseFloat(getComputedStyle(overlay).paddingBottom);
    expect(paddingBottom()).toBeCloseTo(edge);

    const endCoordinates = { screenX: 0, screenY: height - KEYBOARD, width: 390, height: KEYBOARD };
    act(() => {
      keyboardListeners.get('keyboardDidShow')?.({ endCoordinates } as KeyboardEvent);
    });
    await waitFor(() => expect(paddingBottom()).toBeCloseTo(edge + KEYBOARD));

    act(() => {
      keyboardListeners.get('keyboardDidHide')?.({ endCoordinates: { ...endCoordinates, screenY: height, height: 0 } } as KeyboardEvent);
    });
    await waitFor(() => expect(paddingBottom()).toBeCloseTo(edge));
  });
});
