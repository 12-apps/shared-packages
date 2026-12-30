import { describe, expect, it } from 'vitest';

import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { accentInk, triggerAccentInk } from './accent-ink';
import { chipInk } from './CategoryPanel.look.native';
import { triggerInk } from './CategoryTrigger.look.native';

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

  it('keeps the unselected trigger in the text colour', () => {
    expect(triggerInk(theme, false)).toBe(theme.palette.text.primary);
  });

  it('writes the picked chips in the accent ink', () => {
    expect(chipInk(theme)).toBe(accentInk(theme));
  });
});
