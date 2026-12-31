/** What each condition of the native chip's styles decides, read off `chipPaint` with nothing drawn (FUT-8232). */
import { describe, expect, it } from 'vitest';

import { chipInlineStyle, chipPaint } from '../Chip.look.native';
import { createUiTheme } from '../../../../tokens/theme';

const theme = createUiTheme({ mode: 'light' });

describe('the native styles of a chip, by condition', () => {
  it('borders an outlined accent chip in its mark, not in the label’s ink', () => {
    const { container, iconColor, label } = chipPaint(theme, 'outlined', 'primary', false);
    expect(label.color).not.toBe(iconColor);
    expect(container.borderColor).toBe(iconColor);
  });

  it('sets a soft chip’s label semibold, and no other', () => {
    expect(chipPaint(theme, 'soft', 'primary', false).label.fontWeight).toBe('600');
    expect(chipPaint(theme, 'filled', 'primary', false).label.fontWeight).toBeUndefined();
  });

  it('states a see-through ground for a chip that paints none', () => {
    expect(chipPaint(theme, 'outlined', 'neutral', false).container.backgroundColor).toBe('transparent');
  });

  it('rings an outlined chip alone while it is held down', () => {
    expect(chipPaint(theme, 'outlined', 'neutral', false).pressedRing).toBeDefined();
    expect(chipPaint(theme, 'filled', 'neutral', false).pressedRing).toBeUndefined();
    expect(chipPaint(theme, 'soft', 'neutral', false).pressedRing).toBeUndefined();
  });

  it('widens the border of an inline outlined chip alone', () => {
    expect(chipInlineStyle('outlined', false).container).toHaveProperty('borderWidth');
    expect(chipInlineStyle('filled', false).container).not.toHaveProperty('borderWidth');
  });
});
