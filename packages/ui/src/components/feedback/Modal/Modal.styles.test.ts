import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { panelSx } from './Modal.styles';
import type { ModalVariant } from './Modal.base';

/**
 * Top and bottom slide in, and MUI's `Slide` writes its own `transform` on the
 * panel. A `translateX(-50%)` used to centre them was replaced by it, leaving
 * the panel starting at the centre line and running off the right edge. They
 * are centred by auto side margins between `left: 0` and `right: 0` instead.
 */
const theme = createTheme();

function sx(variant: ModalVariant): ReturnType<typeof panelSx> {
  return panelSx(theme, {
    variant,
    size: 'md',
    borderRadius: 'lg',
    glass: false,
    gradient: false,
    glow: false,
    pulse: false,
  });
}

describe('Modal web placement', () => {
  it.each(['top', 'bottom'] as const)('centres the %s panel with auto margins, never a transform Slide would replace', (variant) => {
    const style = sx(variant);
    expect(style).toMatchObject({ left: 0, right: 0, marginLeft: 'auto', marginRight: 'auto' });
    expect(style.transform).toBeUndefined();
    expect(JSON.stringify(style)).not.toContain('translateX(-50%)');
  });
});
