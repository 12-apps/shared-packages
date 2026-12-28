/**
 * `@12-apps/ui/utils` on React Native. The helpers that mean the same on a
 * phone, and `exportRows` through the share sheet. What only a browser can
 * answer (class names, CSS viewport units, a DOM scroller) is left out, each
 * named in `./NATIVE-NOTES.md`.
 */
export { exportRows, type ExportColumn } from './export-rows.native';
export {
  REVEAL_GAP,
  REVEAL_SETTLE_MS,
  revealDelta,
  type RevealBox,
  type RevealInset,
  type RevealOptions,
} from './reveal-block.core';
export { withDefaults } from './withDefaults';
