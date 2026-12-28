import { describe, expect, it } from 'vitest';

import * as layers from './layers.native';
import { createUiTheme } from './theme';

describe('@12-apps/ui/tokens/layers (native)', () => {
  it('keeps the web ladder: 1300 for the first sheet, 10 a step, 100 of headroom', () => {
    expect(layers.MODAL_STACK_BASE_Z_INDEX).toBe(1300);
    expect(layers.MODAL_STACK_Z_INDEX_STEP).toBe(10);
    expect(layers.STACKED_OVERLAY_CLEARED_LEVELS).toBe(10);
    expect(layers.STACKED_OVERLAY_HEADROOM).toBe(100);
  });

  it('puts an overlay above ten stacked sheets of the native theme', () => {
    const theme = createUiTheme();
    expect(layers.stackedOverlayZIndex(theme)).toBe(theme.zIndex.modal + 100);
    const deepest = layers.MODAL_STACK_BASE_Z_INDEX + layers.MODAL_STACK_Z_INDEX_STEP * (layers.STACKED_OVERLAY_CLEARED_LEVELS - 1);
    expect(layers.stackedOverlayZIndex(theme)).toBeGreaterThan(deepest);
  });

  it('follows a host that moved zIndex.modal', () => {
    expect(layers.stackedOverlayZIndex({ zIndex: { appBar: 1, drawer: 2, modal: 5000, snackbar: 3, tooltip: 4 } })).toBe(5100);
  });
});
