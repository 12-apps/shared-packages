import { describe, expect, it } from 'vitest';

import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { accentInk, accentWash, triggerAccentInk } from './accent-ink';
import { chipInk } from './CategoryPanel.look.native';
import { triggerClearPictureStyle, triggerInk } from './CategoryTrigger.look.native';

// FUT-9251: native wrote the selected trigger, its × and the picked chips in `primary.dark` in both modes.
describe.each(['light', 'dark'] as const)('native category ink in %s mode', (mode) => {
  const theme = createUiTheme({ mode });

  it('writes the selected trigger and its × in the accent ink', () => {
    expect(triggerInk(theme, true)).toBe(accentInk(theme));
  });

  it('writes the selected trigger on the fill of a Box around, and a chip on the panel', () => {
    const typed = createUiTheme({ mode, palette: { primary: '#1B263B' } });
    const inBox = wordsAsTyped(typed, typed.palette.text.primary);
    expect(triggerInk(inBox, true)).toBe(triggerAccentInk(inBox));
    expect(triggerInk(inBox, true)).not.toBe(accentInk(inBox));
    expect(chipInk(inBox)).toBe(accentInk(typed));
  });

  it('writes the selected trigger and its pressed × at 4.5 inside a Box filled with the brand', () => {
    const fill = theme.palette.primary.main;
    const inBox = wordsAsTyped(theme, fill);
    const rest = paintedOver([accentWash(inBox)], [fill]);
    const { backgroundColor } = triggerClearPictureStyle(inBox, { pressed: true, focused: false });
    for (const ground of [...rest, ...paintedOver([String(backgroundColor)], rest)]) expect(exactSeen(triggerInk(inBox, true), ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the unselected trigger in the text colour', () => {
    expect(triggerInk(theme, false)).toBe(theme.palette.text.primary);
  });

  it('writes the picked chips in the accent ink', () => {
    expect(chipInk(theme)).toBe(accentInk(theme));
  });
});
