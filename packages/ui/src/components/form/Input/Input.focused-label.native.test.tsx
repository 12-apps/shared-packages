/** The native focused label holds the theme's contrast as the web's does (`../__tests__/focused-label.test.tsx`, FUT-8240). */
import { describe, expect, it } from 'vitest';

import { labelStyle, type FieldState } from './Input.look.native';
import { roleWord } from '../../../tokens/role-paint';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';

const PRIMARIES = ['#6366F1', '#818CF8', '#F8D7A8', '#1B263B', '#00C853'];
const FOCUSED: FieldState = { focused: true, error: false, disabled: false };
const inkOf = (theme: ReturnType<typeof createUiTheme>, state: Partial<FieldState> = {}): string =>
  labelStyle(theme, 'outlined', 'md', { ...FOCUSED, ...state }).color as string;

describe.each(['light', 'dark'] as const)('the focused label of a native field, %s', (mode) => {
  it.each([4.5, 7].flatMap((text) => PRIMARIES.map((primary) => ({ text, primary }))))('reads at $text with $primary', ({ text, primary }) => {
    const theme = Object.assign(createUiTheme({ mode, palette: { primary } }), { contrast: { text } });
    const { paper, default: page } = theme.palette.background;
    expect(exactSeen(inkOf(theme), paper)).toBeGreaterThanOrEqual(text);
    expect(exactSeen(inkOf(theme), page)).toBeGreaterThanOrEqual(text);
  });

  it('gives way to disabled, error and warning', () => {
    const theme = createUiTheme({ mode });
    const { text, danger, warning } = theme.palette;
    expect(inkOf(theme, { disabled: true })).toBe(text.disabled);
    expect(inkOf(theme, { error: true })).toBe(roleWord(danger));
    expect(inkOf(theme, { warning: true })).toBe(roleWord(warning));
  });
});
