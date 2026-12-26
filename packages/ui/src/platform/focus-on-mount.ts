import * as React from 'react';

/**
 * How many frames a field asks for the focus before it gives up: about half a
 * second, which covers a sheet or a popover sliding in. While a sheet slides,
 * the browser refuses the focus (and `autoFocus` with it) below 600 px.
 */
export const FOCUS_ON_MOUNT_TRIES = 30;

/** Whatever takes the focus: the web field's `<input>`. */
export interface FocusTarget {
  focus(): void;
}

/**
 * `Input`'s `focusOnMount` on the web: the field asks for the focus as it
 * mounts, then frame after frame until it has it once; then it stops, so a
 * focus the person moves elsewhere is never taken back. A device asks once,
 * when its layer is shown (`text-input-focus-on-mount.native.ts`): React
 * Native ignores a second `focus()`, and what refuses there is the window.
 */
export function useFocusOnMount<T extends FocusTarget>(
  wanted: boolean,
  field: React.RefObject<T | null>,
  hasFocus: (node: T) => boolean,
): void {
  const has = React.useRef(hasFocus);
  has.current = hasFocus;
  React.useEffect(() => {
    if (!wanted) return undefined;
    let tries = 0;
    let frame = 0;
    const attempt = (): void => {
      const node = field.current;
      if (!node || tries >= FOCUS_ON_MOUNT_TRIES) return;
      tries += 1;
      node.focus();
      if (!has.current(node)) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [wanted, field]);
}
