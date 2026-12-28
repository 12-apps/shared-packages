import { moveKeyboardFocus } from '../../../platform/focus.native';
import { COLUMN_KEYS, rovingTarget } from '../../../platform/roving-focus';
import { webKeyDown } from '../../../platform/web-keys';

/** The rows of a flyout that can take the focus, in the order they are drawn. */
const ROWS = '[data-testid^="navigation-menu-item-"]:not([aria-disabled="true"]):not([disabled])';

/** The flyout's box where there is a keyboard (react-native-web); typed by shape, as the native program has no DOM lib. */
interface RowsRoot {
  querySelectorAll: (selector: string) => ArrayLike<object>;
}

const isRowsRoot = (node: unknown): node is RowsRoot =>
  typeof node === 'object' && node !== null && 'querySelectorAll' in node && typeof node.querySelectorAll === 'function';

/**
 * `{ onKeyDown }` for a flyout's box: ArrowDown and ArrowUp move the focus to
 * the next and previous row, round the ends, and Home and End to the first and
 * last, as MUI's `MenuList` does. A nested parent's rows count once they are
 * drawn. A device sends no key events: its own focus navigation walks the rows.
 */
export function flyoutKeys(): object {
  return webKeyDown((event) => {
    // MUI's MenuList leaves a key held with Ctrl, Alt or Meta to the browser and the app's shortcuts.
    if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return;
    if (!isRowsRoot(event.currentTarget)) return;
    const rows = Array.from(event.currentTarget.querySelectorAll(ROWS));
    const target = rovingTarget(
      rows.map((_, index) => index),
      rows.findIndex((node) => node === event.target),
      event.key,
      COLUMN_KEYS,
    );
    if (target === undefined) return;
    event.preventDefault();
    moveKeyboardFocus(rows[target]);
  });
}
