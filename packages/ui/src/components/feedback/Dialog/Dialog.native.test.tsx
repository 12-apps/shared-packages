import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, Pressable, Text as RNText, type EmitterSubscription, type KeyboardEvent } from 'react-native';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Dialog } from './Dialog.native';
import {
  dialogBackdrop,
  dialogKeyboardLift,
  dialogLook,
  dialogRadius,
  type DialogLookArgs,
} from './Dialog.look.native';
import { DIALOG_MAX_WIDTH, DIALOG_PAPER_SHADOW } from './Dialog.metrics';
import {
  DialogActions,
  DialogContent,
  DialogHeader,
  dialogSubtitleStyle,
  dialogTitleStyle,
} from './DialogParts.native';
import { pressWithMouse, tap } from '../../../__tests__/press.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { UiShadow } from '../../../tokens/shadow';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web, so `Modal` becomes the `[role="dialog"]`
 * overlay the shared stories query and the resolved style is what the browser
 * would paint. What is asserted is the NUMBERS — the same ones
 * `Dialog.styles.ts` derives its CSS from — and the structure.
 */
const theme = createUiTheme();

function look(over: Partial<DialogLookArgs> = {}): ReturnType<typeof dialogLook> {
  return dialogLook(theme, {
    variant: 'default',
    size: 'md',
    borderRadius: 'lg',
    glass: false,
    glow: false,
    pulse: false,
    ...over,
  });
}

const shadows = (style: { boxShadow?: unknown }): UiShadow[] => style.boxShadow as UiShadow[];

describe('Dialog (native)', () => {
  it('renders nothing until it is open, then a modal dialog', () => {
    const { rerender } = render(
      <Dialog open={false} dataTestId="d">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    // Counted rather than asserted absent: nothing was removed, the modal was
    // simply never mounted, and the flakiness gate reads a `queryBy` absence
    // check as an unguarded wait for a removal.
    expect(screen.queryAllByRole('dialog')).toHaveLength(0);
    expect(screen.queryAllByTestId('d')).toHaveLength(0);

    rerender(
      <Dialog open dataTestId="d">
        <DialogContent dataTestId="d">corpo</DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByTestId('d')).toBeInTheDocument();
    expect(screen.getByTestId('d-content')).toHaveTextContent('corpo');
  });

  it('sets the title as a level-2 heading, as MUI renders an h2', () => {
    render(
      <Dialog open title="Confirmar" dataTestId="d">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    const heading = screen.getByRole('heading', { name: 'Confirmar' });
    expect(heading).toHaveAttribute('aria-level', '2');
  });

  it('titles itself, describes itself and offers a close button', () => {
    const onClose = vi.fn();
    render(
      <Dialog open title="Excluir?" description="Não dá para desfazer." onClose={onClose} dataTestId="d">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );

    expect(screen.getByTestId('d-title')).toHaveTextContent('Excluir?');
    expect(screen.getByTestId('d-title')).toHaveTextContent('Não dá para desfazer.');
    fireEvent.click(screen.getByTestId('d-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('names the close button with the caller label (FUT-3860)', () => {
    render(
      <Dialog open title="T" closeLabel="Fechar" onClose={vi.fn()} dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('d-close')).toHaveAttribute('aria-label', 'Fechar');
  });

  it('draws the close glyph in the secondary ink', () => {
    render(<Dialog open title="T" onClose={vi.fn()} dataTestId="d">corpo</Dialog>);
    expect(screen.getByTestId('d-close').querySelector('path')).toHaveAttribute('fill', theme.palette.text.secondary);
  });

  it('keeps its own dismissal on a backdrop press when the caller passes Modal an onDismiss', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<Dialog open onClose={onClose} onDismiss={onDismiss} dataTestId="d">corpo</Dialog>);
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('stays put under persistent, and tells a caller\'s onDismiss nothing', () => {
    const onClose = vi.fn();
    const onDismiss = vi.fn();
    render(<Dialog open persistent onClose={onClose} onDismiss={onDismiss} dataTestId="d">corpo</Dialog>);
    pressWithMouse(screen.getByTestId('d-backdrop'));
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('tells the caller\'s onDismiss once the dialog is gone, as Modal does', async () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Dialog open onDismiss={onDismiss} dataTestId="d">corpo</Dialog>);
    expect(onDismiss).not.toHaveBeenCalled();
    rerender(<Dialog open={false} onDismiss={onDismiss} dataTestId="d">corpo</Dialog>);
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it('falls back to "close" for the close button name, as it always read', () => {
    render(
      <Dialog open title="T" onClose={vi.fn()} dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('d-close')).toHaveAttribute('aria-label', 'close');
  });

  it('hides the close button when asked, and when there is nothing to close to', () => {
    const { rerender } = render(
      <Dialog open title="T" showCloseButton={false} onClose={vi.fn()} dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    expect(screen.queryAllByTestId('d-close')).toHaveLength(0);

    rerender(
      <Dialog open title="T" dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    expect(screen.queryAllByTestId('d-close')).toHaveLength(0);
  });

  it.each(['default', 'bottom-sheet'] as const)('closes %s on Escape unless persistent', (variant) => {
    // React Native routes Escape through `Modal`'s `onRequestClose`, which the
    // dialog hands `undefined` when persistent. `PersistentDialogTest` covers
    // the refusal; nothing covered the plain dialog answering it.
    // react-native-web listens for `keyup` on the document, not `keydown`.
    const onClose = vi.fn();
    const { unmount } = render(
      <Dialog open variant={variant} onClose={onClose} dataTestId="plain">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();

    const onCloseFirm = vi.fn();
    render(
      <Dialog open variant={variant} persistent onClose={onCloseFirm} dataTestId="firm">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(onCloseFirm).not.toHaveBeenCalled();
  });

  it.each(['default', 'bottom-sheet'] as const)('closes %s on backdrop press unless persistent', (variant) => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open variant={variant} onClose={onClose} dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <Dialog open variant={variant} persistent onClose={onClose} dataTestId="d">
        <DialogContent>x</DialogContent>
      </Dialog>,
    );
    pressWithMouse(screen.getByTestId('d-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('sits on the paper at MUI elevation 24, capped at the size it was given', () => {
    const paper = look().paper;
    expect(paper.backgroundColor).toBe(theme.palette.background.paper);
    expect(paper.maxWidth).toBe(DIALOG_MAX_WIDTH.md);
    expect(paper.maxHeight).toBe('100%');
    expect(shadows(paper)).toEqual(DIALOG_PAPER_SHADOW);
    expect(look({ size: 'xs' }).paper.maxWidth).toBe(400);
    expect(look({ size: 'xl' }).paper.maxWidth).toBe(1200);
  });

  it('cuts every named radius to the web lengths', () => {
    expect(dialogRadius(theme, 'none')).toBe(0);
    expect(dialogRadius(theme, 'sm')).toBe(4);
    expect(dialogRadius(theme, 'md')).toBe(8);
    expect(dialogRadius(theme, 'lg')).toBe(16);
    expect(dialogRadius(theme, 'xl')).toBe(24);
  });

  it('paints glass, glow and the scrim with the web palette arithmetic', () => {
    const glass = look({ variant: 'glass' }).paper;
    expect(glass.backgroundColor).toBe('rgba(255, 255, 255, 0.1)');
    expect(glass.borderColor).toBe('rgba(99, 102, 241, 0.2)');
    expect(shadows(glass)[0]).toMatchObject({ offsetY: 8, blurRadius: 32, color: 'rgba(0, 0, 0, 0.1)' });

    expect(shadows(look({ glow: true }).paper)).toEqual([
      { offsetX: 0, offsetY: 0, blurRadius: 40, spreadDistance: 0, color: 'rgba(99, 102, 241, 0.3)' },
    ]);
    // A glass paper declares its own shadow after the decorations, as the `sx` does.
    expect(shadows(look({ glow: true, variant: 'glass' }).paper)[0]).toMatchObject({ blurRadius: 32 });

    expect(dialogBackdrop(false).backgroundColor).toBe('rgba(0, 0, 0, 0.5)');
    expect(dialogBackdrop(true).backgroundColor).toBe('rgba(0, 0, 0, 0.2)');
  });

  it('fills the screen for fullscreen and pins the drawer to the right edge', () => {
    const full = look({ variant: 'fullscreen' });
    expect(full.paper).toMatchObject({ width: '100%', height: '100%', borderRadius: 0 });
    expect(full.overlay).toEqual({ flex: 1 });

    const drawer = look({ variant: 'drawer', size: 'sm' });
    expect(drawer.overlay.alignItems).toBe('flex-end');
    // Square, because the web's own `${radius}px 0 0 ${radius}px` is invalid CSS
    // and MUI's Drawer paper is `square`. See NATIVE-NOTES.md.
    expect(drawer.paper).toMatchObject({ width: 600, height: '100%', borderRadius: 0 });
  });

  it('lets a raw body scroll, as MUI\'s overflow-y: auto paper does', () => {
    // The paper is `maxHeight: '100%'` with its overflow hidden, so a plain
    // wrapper clipped overlong raw children with no way to reach the rest.
    // `DialogContent` already scrolled; raw children were the one path left.
    const raw = render(
      <Dialog open dataTestId="raw">
        <RNText>corpo muito longo</RNText>
      </Dialog>,
    );
    const rawBody = screen.getByTestId('raw').firstElementChild as HTMLElement;
    raw.unmount();

    // Compared against the slot that already scrolled rather than against
    // react-native-web's own class names, so a rename moves both together.
    render(
      <Dialog open dataTestId="slot">
        <DialogContent dataTestId="slot">corpo</DialogContent>
      </Dialog>,
    );
    expect(rawBody.className).toBe(screen.getByTestId('slot-content').className);
  });

  it('draws the pulse ring only when asked, and fills the screen for fullscreen', () => {
    const { unmount } = render(
      <Dialog open pulse dataTestId="p">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('p-pulse')).toBeInTheDocument();
    unmount();

    render(
      <>
        <Dialog open dataTestId="plain">
          <DialogContent>corpo</DialogContent>
        </Dialog>
        <Dialog open variant="fullscreen" dataTestId="full">
          <DialogContent>corpo</DialogContent>
        </Dialog>
      </>,
    );
    expect(screen.queryAllByTestId('plain-pulse')).toHaveLength(0);
    // `fullscreen` gives up the max width and the rounded corners entirely.
    expect(screen.getByTestId('full')).toHaveStyle({ width: '100%', height: '100%' });
  });

  it('pads raw children itself and stands back for the spacing slots', () => {
    render(
      <Dialog open dataTestId="raw">
        <span data-testid="bare">solto</span>
      </Dialog>,
    );
    // The wrapper is the paper's only child besides nothing: 24px each side.
    const bare = screen.getByTestId('bare');
    expect(bare.parentElement).toHaveStyle({ paddingLeft: '24px', paddingBottom: '20px' });

    render(
      <Dialog open dataTestId="slotted">
        <DialogContent dataTestId="slotted">corpo</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('slotted-content').parentElement).toBe(screen.getByTestId('slotted'));
  });

  it('tightens the body under a HEADER CHILD too, which is how every story writes it', () => {
    // The web's rule is a CSS sibling selector, so it fires however the title
    // arrived. Native reads a context, and it used to be set from the `title`
    // PROP alone — the one composition nothing uses. A header child took the
    // untitled 24px inset where the web gives 12px.
    render(
      <Dialog open dataTestId="d">
        <DialogHeader title="T" />
        <DialogContent dataTestId="d">corpo</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('d-content').firstElementChild).toHaveStyle({ paddingTop: '12px' });
  });

  it('tightens the body under a title and halves it when dense', () => {
    render(
      <Dialog open title="T" dataTestId="titled">
        <DialogContent dataTestId="titled">corpo</DialogContent>
      </Dialog>,
    );
    // The padding lives on the scroll view's content container.
    expect(screen.getByTestId('titled-content').firstElementChild).toHaveStyle({
      paddingTop: '12px',
      paddingLeft: '24px',
    });

    render(
      <Dialog open dataTestId="plain">
        <DialogContent dense dataTestId="plain">corpo</DialogContent>
      </Dialog>,
    );
    expect(screen.getByTestId('plain-content').firstElementChild).toHaveStyle({
      paddingTop: '12px',
      paddingLeft: '12px',
    });
  });

  it('aligns the actions and spaces them a unit apart', () => {
    render(
      <>
        <DialogActions dataTestId="right">a</DialogActions>
        <DialogActions alignment="space-between" spacing={2} dataTestId="spread">b</DialogActions>
      </>,
    );
    expect(screen.getByTestId('right-actions')).toHaveStyle({
      justifyContent: 'flex-end',
      padding: '16px',
      gap: '8px',
    });
    expect(screen.getByTestId('spread-actions')).toHaveStyle({
      justifyContent: 'space-between',
      gap: '16px',
    });
  });

  it('types the title and subtitle in MUI h6 and body2, and rules a custom header', () => {
    expect(dialogTitleStyle(theme).fontSize).toBe(20);
    expect(dialogSubtitleStyle(theme)).toMatchObject({
      fontSize: 14,
      color: theme.palette.text.secondary,
      marginTop: 4,
    });

    render(<DialogHeader dataTestId="custom">livre</DialogHeader>);
    expect(screen.getByTestId('custom-header')).toHaveStyle({
      padding: '16px',
      borderBottomWidth: '1px',
    });
  });

  it('breaks a long subtitle word inside the header, as React Native text does', () => {
    const name = 'W'.repeat(60);
    render(<DialogHeader title="Review" subtitle={name} />);
    const subtitle = screen.getByText(name);
    expect(getComputedStyle(subtitle).wordWrap).toBe('break-word');
    expect(subtitle.parentElement).toHaveStyle({ flexShrink: '1' });
  });

  it('reads the provider theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <Dialog open dataTestId="dark">
          <DialogContent>x</DialogContent>
        </Dialog>
      </UiProvider>,
    );
    expect(screen.getByTestId('dark')).toHaveStyle({ backgroundColor: 'rgb(18, 18, 18)' });
  });
});

/**
 * The soft keyboard (FUT-3021). `Modal` asks Android for
 * `SOFT_INPUT_ADJUST_RESIZE`, which edge-to-edge defeats: the window keeps its
 * full height and the keyboard is drawn over the paper's bottom — where the
 * actions are. The overlay measures the overlap itself and takes it off the
 * paper's room.
 *
 * Driven through the same two pipes a device uses: `Keyboard`'s events, and the
 * overlay's `onLayout`, which react-native-web measures from a ResizeObserver
 * and the element's offset box — neither of which jsdom lays out, so both are
 * supplied here with the numbers of a 640dp-tall phone.
 */
describe('Dialog (native) under the soft keyboard (FUT-3021)', () => {
  const WINDOW = 640;
  const KEYBOARD = 300;

  type KeyboardListener = (event: KeyboardEvent) => void;
  const keyboardListeners = new Map<string, KeyboardListener>();
  const layout: { notify?: ResizeObserverCallback } = {};

  /** react-native-web builds ONE observer for every `onLayout`, on first use. */
  class LayoutObserver {
    constructor(notify: ResizeObserverCallback) {
      layout.notify = notify;
    }
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }

  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    keyboardListeners.clear();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      keyboardListeners.set(name, listener);
      return { remove: () => keyboardListeners.delete(name) } as unknown as EmitterSubscription;
    });
  });

  afterEach(() => {
    vi.mocked(Keyboard.addListener).mockRestore();
  });

  /** The overlay is the paper's parent: the box whose padding bounds it. */
  function overlayOf(testId: string): HTMLElement {
    return screen.getByTestId(testId).parentElement as HTMLElement;
  }

  /**
   * Lays the overlay out `height` tall, as the modal's window would.
   * react-native-web measures on the next tick, so every assertion that needs
   * the answer waits for it.
   */
  function layOut(overlay: HTMLElement, height: number): void {
    Object.defineProperty(overlay, 'offsetHeight', { configurable: true, value: height });
    act(() => {
      layout.notify?.([{ target: overlay } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    });
  }

  function keyboard(event: 'keyboardDidShow' | 'keyboardDidHide', screenY = WINDOW): void {
    const endCoordinates = { screenX: 0, screenY, width: 360, height: WINDOW - screenY };
    act(() => {
      keyboardListeners.get(event)?.({ endCoordinates } as KeyboardEvent);
    });
  }

  /** The height the paper may fill: the overlay less its own padding. */
  function room(overlay: HTMLElement, height: number): number {
    const style = getComputedStyle(overlay);
    return height - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  }

  it('takes the keyboard off the paper\'s room, and gives it back when it goes', async () => {
    render(
      <Dialog open title="Código" dataTestId="d">
        <DialogContent>corpo</DialogContent>
        <DialogActions>ações</DialogActions>
      </Dialog>,
    );
    const overlay = overlayOf('d');
    layOut(overlay, WINDOW);
    const before = room(overlay, WINDOW);
    expect(before).toBe(WINDOW - 2 * 16);

    keyboard('keyboardDidShow', WINDOW - KEYBOARD);
    await waitFor(() => expect(room(overlay, WINDOW)).toBe(before - KEYBOARD));
    // The margin above the keyboard is the one the paper keeps from any edge.
    expect(overlay).toHaveStyle({ paddingBottom: `${16 + KEYBOARD}px` });

    keyboard('keyboardDidHide');
    await waitFor(() => expect(room(overlay, WINDOW)).toBe(before));
  });

  it('takes it off at once when it opens with the keyboard already up, which sends no event', async () => {
    // react-native-web's `Keyboard` has no `metrics`: a device's has.
    Object.assign(Keyboard, { metrics: () => ({ screenX: 0, screenY: WINDOW - KEYBOARD, width: 360, height: KEYBOARD }) });
    render(<Dialog open dataTestId="late"><DialogContent>corpo</DialogContent></Dialog>);
    Object.assign(Keyboard, { metrics: undefined });
    const overlay = overlayOf('late');
    layOut(overlay, WINDOW);
    await waitFor(() => expect(overlay).toHaveStyle({ paddingBottom: `${16 + KEYBOARD}px` }));
  });

  it('lifts nothing when the window already ends at the keyboard', async () => {
    // A host that is not edge-to-edge still gets its window resized, so the
    // overlay already stops at the keyboard: lifting it again would halve the
    // room for no reason.
    render(
      <Dialog open dataTestId="resized">
        <DialogContent>corpo</DialogContent>
      </Dialog>,
    );
    const overlay = overlayOf('resized');
    keyboard('keyboardDidShow', WINDOW - KEYBOARD);

    // Over a window that did NOT shrink, the keyboard is lifted — so the zero
    // below is the arithmetic, not a pipe that never delivered.
    layOut(overlay, WINDOW);
    await waitFor(() => expect(room(overlay, WINDOW)).toBe(WINDOW - 2 * 16 - KEYBOARD));

    layOut(overlay, WINDOW - KEYBOARD);
    await waitFor(() => expect(room(overlay, WINDOW - KEYBOARD)).toBe(WINDOW - KEYBOARD - 2 * 16));
  });

  it('keeps the variant\'s own margin, and none for the papers that fill the screen', () => {
    expect(dialogKeyboardLift(theme, 'default', 0)).toBeNull();
    expect(dialogKeyboardLift(theme, 'default', KEYBOARD)).toEqual({ paddingBottom: 16 + KEYBOARD });
    expect(dialogKeyboardLift(theme, 'glass', KEYBOARD)).toEqual({ paddingBottom: 16 + KEYBOARD });
    expect(dialogKeyboardLift(theme, 'fullscreen', KEYBOARD)).toEqual({ paddingBottom: KEYBOARD });
    expect(dialogKeyboardLift(theme, 'drawer', KEYBOARD)).toEqual({ paddingBottom: KEYBOARD });
  });
});

describe('Dialog (native) kept mounted inside a Pressable', () => {
  it.each([
    ['the mouse', pressWithMouse],
    ['a touch', tap],
  ])('closes from a press outside by %s, and the parent is not pressed', async (_, press) => {
    const card = vi.fn();
    const closed = vi.fn();
    function Card(): React.JSX.Element {
      const [open, setOpen] = React.useState(true);
      return (
        <Pressable onPress={card} testID="card">
          <Dialog
            open={open}
            onClose={() => {
              closed();
              setOpen(false);
            }}
            dataTestId="d"
          >
            <RNText>Aviso</RNText>
          </Dialog>
        </Pressable>
      );
    }
    render(<Card />);
    press(screen.getByTestId('d-backdrop'));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(card).not.toHaveBeenCalled();
    pressWithMouse(screen.getByTestId('card'));
    expect(card).toHaveBeenCalledTimes(1);
  });
});
