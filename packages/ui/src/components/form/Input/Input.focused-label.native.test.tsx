/** The native focused label reads the same `primary.ink` as the web's (`__tests__/input-focused-label.test.tsx`, FUT-8240). */
import { describe, expect, it } from 'vitest';

import { labelStyle, type FieldState } from './Input.look.native';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const PRIMARIES = ['#6366F1', '#818CF8', '#F8D7A8', '#1B263B', '#00C853'];
const FOCUSED: FieldState = { focused: true, error: false, disabled: false };
const inkOf = (theme: ReturnType<typeof createUiTheme>, state: Partial<FieldState> = {}) =>
  labelStyle(theme, 'outlined', 'md', { ...FOCUSED, ...state }).color as string;

describe.each(['light', 'dark'] as const)('the focused label of a native Input, %s', (mode) => {
  it.each([4.5, 7].flatMap((text) => PRIMARIES.map((primary) => ({ text, primary }))))('reads at $text with $primary', ({ text, primary }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: { primary } });
    expect(inkOf(theme)).toBe(theme.palette.primary.ink);
    expect(getContrastRatio(inkOf(theme), theme.palette.background.paper)).toBeGreaterThanOrEqual(text);
  });

  it('gives way to disabled, error and warning', () => {
    const theme = createUiTheme({ mode });
    const { text, primary } = theme.palette;
    expect(inkOf(theme, { disabled: true })).toBe(text.disabled);
    expect(inkOf(theme, { error: true })).not.toBe(primary.ink);
    expect(inkOf(theme, { warning: true })).not.toBe(primary.ink);
  });
});
