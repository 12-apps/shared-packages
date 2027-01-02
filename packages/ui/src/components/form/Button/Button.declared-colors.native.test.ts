/** THE COLOURS A NATIVE BUTTON CALCULATES, WRITTEN DOWN (FUT-8231): one that moves and still reads is a change of look all the same. */
import { expect, it } from 'vitest';

import { createUiTheme } from '../../../tokens/theme';
import { NATIVE_COLOURS } from './__tests__/Button.written-colors';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { heldHere } from './Button.native.press';

const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ name: `${mode} at ${text}`, theme: { ...createUiTheme({ mode }), contrast: { text } } })));

const DRAWN = [['outline', 'primary'], ['outline', 'neutral'], ['glass', 'primary'], ['ghost', 'primary'], ['text', 'neutral'], ['solid', 'success']] as const;

const write = (): Record<string, unknown> => Object.fromEntries(CASES.map(({ name, theme }) => [name, Object.fromEntries(DRAWN.map(([variant, color]) => {
  const palette = buttonPalette(theme, color);
  const { label, container, pressed } = heldHere(theme, variant, palette, paintFor(theme, variant, color, palette, false));
  return [`${variant} ${color}`, [label.color, container.borderColor, container.backgroundColor, pressed.borderColor, pressed.backgroundColor].map(String).join(' | ')];
}))]));

it('the colours a native button calculates are these in each mode, at each number', () => {
  expect(write()).toEqual(NATIVE_COLOURS);
});
