import * as React from 'react';
import {
  Keyboard,
  Platform,
  type KeyboardEvent,
  type KeyboardEventName,
  type LayoutChangeEvent,
  type View,
} from 'react-native';

/**
 * HOW FAR THE SOFT KEYBOARD COVERS A FULL-WINDOW VIEW, AND NOTHING MORE.
 *
 * React Native's `Modal` asks Android for `SOFT_INPUT_ADJUST_RESIZE`, and under
 * edge-to-edge that asks for nothing: the window keeps its full height and the
 * keyboard is drawn over it. iOS never resized a modal at all. So an overlay
 * that fills the modal has its bottom under the keyboard, and whatever sits
 * there — a dialog's actions — is hidden until the keyboard goes away.
 *
 * This reads the keyboard's own top edge from the `Keyboard` events and the
 * view's own bottom edge from its layout, and answers the difference. Reading
 * the OVERLAP rather than the keyboard's height is what keeps it right when the
 * window DID resize (a host that is not edge-to-edge): the view then already
 * ends at the keyboard, the overlap is zero, and nothing is lifted twice. No
 * soft-input mode is set here, deliberately — a second one would fight the one
 * `Modal` already asks for.
 *
 * The view's layout `y` is relative to its parent, so the view is expected to
 * be the root of a window that starts at the top of the screen — which a
 * `transparent` modal is, on iOS and under Android edge-to-edge alike. A view
 * drawn in the page, under a header or beside anything else, is not: it takes
 * `useKeyboardOverlapInWindow`.
 */
export function keyboardOverlap(viewBottom: number | null, keyboardTop: number | null): number {
  if (viewBottom === null || keyboardTop === null) return 0;
  return Math.max(0, viewBottom - keyboardTop);
}

/** iOS announces the keyboard before it moves; Android only once it has. */
const KEYBOARD_EVENTS: { show: KeyboardEventName; hide: KeyboardEventName } =
  Platform.OS === 'ios'
    ? { show: 'keyboardWillShow', hide: 'keyboardWillHide' }
    : { show: 'keyboardDidShow', hide: 'keyboardDidHide' };

export interface KeyboardOverlap {
  /** How many dp of the view the keyboard covers; `0` while it is down. */
  overlap: number;
  /** Goes on the view being measured. */
  onLayout: (event: LayoutChangeEvent) => void;
}

// react-native-web's `Keyboard` has no `metrics`.
const metricsTop = (): number | null => (Keyboard as Partial<typeof Keyboard>).metrics?.()?.screenY ?? null;

/**
 * The keyboard's top edge on the screen, `null` while it is down. Android
 * re-sends `keyboardDidShow` when the keyboard changes height while it stays up
 * (an emoji panel, a suggestion strip), so this follows those too.
 *
 * A keyboard that is up when the caller mounts sends no event, so it is read from
 * `Keyboard.metrics()`. React Native fills that on `keyboardDidShow` and clears it
 * on `keyboardDidHide`, on both platforms. On iOS a caller that mounts between
 * `keyboardWillHide` and `keyboardDidHide` therefore reads a keyboard that is
 * leaving, and has missed the one event that says so: until it hears an event of
 * its own, `keyboardDidHide` clears it. After that the will events alone decide,
 * so a late `keyboardDidHide` never drops a keyboard already announced again.
 *
 * The other way round, a caller that mounts between `keyboardWillShow` and
 * `keyboardDidShow` reads no keyboard and has missed the one event that announced
 * it: until it hears a will event of its own, `keyboardDidShow` gives it the top.
 *
 * With `listen` false it hears nothing and answers `null`, for a caller that
 * reads the keyboard only while it needs to (a panel while it is open). The
 * render where `listen` turns on reads `Keyboard.metrics()` there and then, so
 * that first render already has the keyboard as it is now: one that rose or fell
 * while it was not listening is never a frame late (FUT-8660).
 */
export function useKeyboardTop(listen = true): number | null {
  // The keyboard top for the `listen` it was read under: read once as listening begins, then only events.
  const [read, setRead] = React.useState(() => ({ listen, top: listen ? metricsTop() : null }));
  let now = read;
  if (read.listen !== listen) {
    now = { listen, top: listen ? metricsTop() : null };
    setRead(now);
  }

  React.useEffect(() => {
    if (!listen) return undefined;
    let heard = false;
    const hear = (top: number | null): void => setRead((was) => ({ ...was, top }));
    const shown = Keyboard.addListener(KEYBOARD_EVENTS.show, (event: KeyboardEvent) => {
      heard = true;
      hear(event.endCoordinates.screenY);
    });
    const hidden = Keyboard.addListener(KEYBOARD_EVENTS.hide, () => {
      heard = true;
      hear(null);
    });
    // For a caller that mounted after the will event: what the keyboard has done by then.
    const missed =
      KEYBOARD_EVENTS.hide === 'keyboardDidHide'
        ? []
        : [
            Keyboard.addListener('keyboardDidShow', (event: KeyboardEvent) => {
              if (!heard) hear(event.endCoordinates.screenY);
            }),
            Keyboard.addListener('keyboardDidHide', () => {
              if (!heard) hear(null);
            }),
          ];
    return () => [shown, hidden, ...missed].forEach((listener) => listener.remove());
  }, [listen]);

  return listen ? now.top : null;
}

/** The keyboard's overlap with the view `onLayout` is put on, the root of its window. */
export function useKeyboardOverlap(): KeyboardOverlap {
  const [viewBottom, setViewBottom] = React.useState<number | null>(null);
  const keyboardTop = useKeyboardTop();

  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setViewBottom(y + height);
  }, []);

  return { overlap: keyboardOverlap(viewBottom, keyboardTop), onLayout };
}

export interface KeyboardOverlapInWindow extends KeyboardOverlap {
  /** Goes on the same view as `onLayout`. */
  ref: React.RefObject<View | null>;
}

/**
 * The same overlap for a view that may start ANYWHERE in the window: its bottom
 * is measured in the window, never read from its layout.
 *
 * A layout event says the view was resized, not that it was moved (a taller
 * header can push it down at the same size), so while the keyboard is up the
 * view is measured after every render as well. A measure that finds the same
 * bottom changes no state, which is what ends the loop.
 */
export function useKeyboardOverlapInWindow(): KeyboardOverlapInWindow {
  const ref = React.useRef<View>(null);
  const [viewBottom, setViewBottom] = React.useState<number | null>(null);
  const keyboardTop = useKeyboardTop();

  const measure = React.useCallback(() => {
    ref.current?.measureInWindow((_x, y, _width, height) => setViewBottom(y + height));
  }, []);

  React.useEffect(() => {
    if (keyboardTop !== null) measure();
  });

  return { overlap: keyboardOverlap(viewBottom, keyboardTop), onLayout: measure, ref };
}
