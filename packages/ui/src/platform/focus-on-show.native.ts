import * as React from 'react';
import { Platform, type ModalProps, type TextInput } from 'react-native';

/** Long enough for the shown window to take the focus, which Android gives it a moment after `onShow`. */
const ANDROID_FOCUS_DELAY_MS = 100;

export interface FocusOnShow {
  fieldRef: React.RefObject<TextInput | null>;
  /** The field's own `autoFocus`. */
  autoFocus: boolean;
  /** The `Modal`'s own `onShow`. */
  onShow: () => void;
}

/**
 * THE FIELD A `Modal` OPENS ON, with the keyboard up.
 *
 * Android's `Modal` shows its window with `FLAG_NOT_FOCUSABLE` and clears it
 * after, while `autoFocus` asks for the keyboard once, as the field is
 * attached: too early, and a later `focus()` on the focused field is a no-op.
 * So on Android the field is focused after `onShow` instead.
 *
 * In a browser `autoFocus` runs before react-native-web's `Modal` notes what
 * had the focus, so closing could not give it back: the field is focused in
 * `onShow` there too, at once. On iOS `autoFocus` is enough.
 */
export function useFocusOnShow(open: boolean, wanted: boolean): FocusOnShow {
  const fieldRef = React.useRef<TextInput>(null);
  const cancel = React.useRef<() => void>(undefined);
  const late = wanted && Platform.OS !== 'ios';

  // A focus still waiting when the modal closes has no field to go to.
  React.useEffect(() => () => cancel.current?.(), [open]);

  const onShow = React.useCallback(() => {
    if (!late) return;
    cancel.current?.();
    cancel.current = whenWindowTakesFocus(() => fieldRef.current?.focus());
  }, [late]);

  return { fieldRef, autoFocus: wanted && !late, onShow };
}

/**
 * Runs `take` once a `Modal` just shown can give its field the keyboard: at
 * once, but on Android a moment later, when its window is no longer
 * `FLAG_NOT_FOCUSABLE`. Returns what drops it, if it has not run yet.
 */
export function whenWindowTakesFocus(take: () => void): () => void {
  if (Platform.OS !== 'android') {
    take();
    return () => undefined;
  }
  const timer = setTimeout(take, ANDROID_FOCUS_DELAY_MS);
  return () => clearTimeout(timer);
}

/** The layer a field is drawn in, as far as taking the focus goes. */
export interface ShownLayer {
  /** Runs `take` once the layer can give a field the keyboard, now if it already can; returns what drops it. */
  whenShown: (take: () => void) => () => void;
}

/** The page itself: a field there may take the focus as it mounts. */
const PAGE: ShownLayer = {
  whenShown: (take) => {
    take();
    return () => undefined;
  },
};

const ShownLayerContext = React.createContext<ShownLayer>(PAGE);

/** What a `Modal` gives the fields in it: the layer, and the `onShow` that tells it it is shown. */
export interface ModalShownLayer {
  layer: ShownLayer;
  onShow: NonNullable<ModalProps['onShow']>;
}

/**
 * THE `Modal` A FIELD SITS IN, FOR A FIELD THAT ASKS FOR THE FOCUS AS IT MOUNTS.
 *
 * The same wait as `useFocusOnShow`'s, for a field that does not know the
 * `Modal` it is in: whatever a field asks before the `Modal` is shown waits
 * for `onShow` (and Android's moment after it); once shown, it runs at once.
 * Closing the `Modal` drops what still waits. A caller's own `onShow` still comes.
 */
export function useModalShownLayer(open: boolean, onShow: ModalProps['onShow']): ModalShownLayer {
  const [waiting] = React.useState(() => new Set<() => void>());
  const state = React.useRef({ shown: false, cancel: (): void => undefined });
  React.useEffect(() => {
    const now = state.current;
    return () => {
      now.cancel();
      now.shown = false;
      waiting.clear();
    };
  }, [open, waiting]);
  const layer = React.useMemo<ShownLayer>(
    () => ({
      whenShown: (take) => {
        if (state.current.shown) return PAGE.whenShown(take);
        waiting.add(take);
        return () => waiting.delete(take);
      },
    }),
    [waiting],
  );
  const told = React.useRef(onShow);
  told.current = onShow;
  const shown = React.useCallback<ModalShownLayer['onShow']>(
    (event) => {
      told.current?.(event);
      state.current.cancel();
      state.current.cancel = whenWindowTakesFocus(() => {
        state.current.shown = true;
        for (const take of [...waiting]) take();
        waiting.clear();
      });
    },
    [waiting],
  );
  return { layer, onShow: shown };
}

/** Draws `children` in `layer`: a field in them that asks for the focus waits for it. */
export function ShownLayerScope({ layer, children }: { layer: ShownLayer; children: React.ReactNode }): React.JSX.Element {
  return React.createElement(ShownLayerContext.Provider, { value: layer }, children);
}

/** The layer the calling field is drawn in: the page, or the `Modal` around it. */
export const useShownLayer = (): ShownLayer => React.useContext(ShownLayerContext);
