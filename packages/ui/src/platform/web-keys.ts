/**
 * KEY EVENTS REACT NATIVE DOES NOT DECLARE.
 *
 * There is no `onKeyDown` on React Native's `ViewProps` or `PressableProps`,
 * because there is no keyboard behind a `View` on a device. react-native-web
 * DOES forward one to the DOM, and a component that stands in for a native
 * control — a chip that removes on Delete, a listbox option that activates on
 * Space — carries those conventions as part of its contract on the web.
 *
 * `webKeyDown` spreads the handler onto a react-native element without that
 * element's props type having to know it, the way `./aria.ts` does for the
 * `aria-*` attributes React Native leaves out. On a device it is simply never
 * called, which is the honest outcome: the gesture is the input there.
 *
 * The event is typed structurally rather than as a DOM `KeyboardEvent`, because
 * the native type program is checked WITHOUT the DOM lib.
 */
export interface WebKeyEvent {
  key: string;
  /** Absent on a synthetic event that has no modifier to report. */
  shiftKey?: boolean;
  preventDefault: () => void;
  stopPropagation: () => void;
  /** True on each keydown a held key sends after its first. */
  repeat?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  /** Where the key went, and the element whose handler this is: the same when it holds the focus itself. */
  target?: unknown;
  currentTarget?: unknown;
}

export type WebKeyHandler = (event: WebKeyEvent) => void;

/** `{ onKeyDown }` as something JSX can spread onto a react-native element. */
export function webKeyDown(handler: WebKeyHandler | undefined): object {
  return handler === undefined ? {} : { onKeyDown: handler };
}

/**
 * `{ onKeyDownCapture }`: ahead of the element's own key handling, so stopping
 * the event here keeps it from react-native-web's `Pressable` too, which starts
 * a press on any Enter it hears.
 */
export function webKeyDownCapture(handler: (event: WebKeyEvent & { stopPropagation: () => void }) => void): object {
  return { onKeyDownCapture: handler };
}

type ListenerCall = (type: 'keydown' | 'keyup', listener: WebKeyHandler, capture: boolean) => void;
type Listened = Record<'addEventListener' | 'removeEventListener', ListenerCall>;
const page = globalThis as unknown as Listened & { document: { body: Listened } };

/**
 * Keeps the rest of the Escape that is down now from a dialog around: the web's
 * closes at each press a held key repeats, and react-native-web's `Modal` at its
 * release, on the document. That one is stopped at the body, so what holds the
 * focus still hears it and shows its ring. A release that went to another window
 * never comes, so the next press ends the wait too.
 */
function keepRestOfEscape(): void {
  const { body } = page.document;
  const leave = (): void => {
    body.removeEventListener('keyup', onUp, false);
    page.removeEventListener('keydown', onPress, true);
  };
  const onUp = (event: WebKeyEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    leave();
  };
  const onPress = (event: WebKeyEvent): void => {
    if (event.key !== 'Escape') return;
    if (event.repeat !== true) return leave();
    event.preventDefault();
    event.stopPropagation();
  };
  body.addEventListener('keyup', onUp, false);
  page.addEventListener('keydown', onPress, true);
}

/** Escape while a drag runs in a browser: heard before anything else and kept from it, so a dialog around the drag stays open. */
export function hearEscape(run: () => void): () => void {
  const onKey = (event: WebKeyEvent): void => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    // Outlives the drag, which is over by the time the key comes up.
    keepRestOfEscape();
    run();
  };
  page.addEventListener('keydown', onKey, true);
  return () => page.removeEventListener('keydown', onKey, true);
}

/** `{ onKeyUp }`, for a key whose release something further out answers: react-native-web's `Modal` closes there. */
export function webKeyUp(handler: (event: WebKeyEvent & { stopPropagation: () => void }) => void): object {
  return { onKeyUp: handler };
}

/**
 * Every key pressed on the page, in a browser (react-native-web): what the web
 * hears on `window`. A device has no page to listen on, so there it hears
 * nothing and the returned stop does nothing.
 */
export function hearPageKeys(onKey: WebKeyHandler): () => void {
  if (typeof page.addEventListener !== 'function') return () => undefined;
  page.addEventListener('keydown', onKey, false);
  return () => page.removeEventListener('keydown', onKey, false);
}
