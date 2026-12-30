/**
 * `@12-apps/ui/utils` on React Native. The helpers that mean the same on a
 * phone, `exportRows` through the share sheet, and the focus helpers, which find
 * nothing on a device (no test id is looked up there). What only a browser can
 * answer (class names, CSS viewport units, a DOM scroller) is left out, each
 * named in `./NATIVE-NOTES.md`.
 */
export { focusByTestId } from './focus-by-test-id.native';
export { focusedControl, holdFocusByTestId, type FocusedControl } from './hold-focus';
export { exportRows, type ExportColumn } from './export-rows.native';
export {
  REVEAL_GAP,
  REVEAL_SETTLE_MS,
  revealDelta,
  type RevealBox,
  type RevealInset,
  type RevealOptions,
  type RevealTopInset,
} from './reveal-block.core';
export { withDefaults } from './withDefaults';
