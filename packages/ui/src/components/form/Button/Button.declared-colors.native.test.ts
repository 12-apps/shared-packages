/** THE COLOURS A NATIVE BUTTON CALCULATES, WRITTEN DOWN (FUT-8231): one that moves and still reads is a change of look all the same. */
import { expect, it } from 'vitest';

import { createUiTheme } from '../../../tokens/theme';
import { buttonPalette } from './Button.metrics';
import { paintFor } from './Button.native';
import { heldHere } from './Button.native.press';

const CASES = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ name: `${mode} at ${text}`, theme: { ...createUiTheme({ mode }), contrast: { text } } })));

const DRAWN = [['outline', 'primary'], ['outline', 'neutral'], ['glass', 'primary'], ['ghost', 'primary'], ['text', 'neutral'], ['solid', 'success']] as const;

it('the colours a native button calculates are these in each mode, at each number', () => {
  const written = CASES.map(({ name, theme }) => [name, Object.fromEntries(DRAWN.map(([variant, color]) => {
    const palette = buttonPalette(theme, color);
    const { label, container, pressed } = heldHere(theme, variant, palette, paintFor(theme, variant, color, palette, false));
    return [`${variant} ${color}`, [label.color, container.borderColor, container.backgroundColor, pressed.borderColor, pressed.backgroundColor].map(String).join(' | ')];
  }))]);
  expect(Object.fromEntries(written)).toMatchInlineSnapshot(`
    {
      "dark at 4.5": {
        "ghost primary": "rgb(173, 180, 250) | undefined | transparent | undefined | rgba(129, 140, 248, 0.1)",
        "glass primary": "rgb(149, 158, 249) | rgba(255, 255, 255, 0.37) | rgba(18, 18, 18, 0.1) | rgba(255, 255, 255, 0.37) | rgba(18, 18, 18, 0.2)",
        "outline neutral": "#fff | rgb(135, 135, 135) | transparent | rgba(255, 255, 255, 0.7) | rgba(255, 255, 255, 0.1)",
        "outline primary": "rgb(149, 158, 249) | #818CF8 | transparent | rgb(136, 141, 195) | rgba(129, 140, 248, 0.1)",
        "solid success": "rgba(0, 0, 0, 0.87) | undefined | #66bb6a | undefined | #388e3c",
        "text neutral": "rgb(164, 164, 164) | undefined | transparent | undefined | rgba(97, 97, 97, 0.1)",
      },
      "dark at 7": {
        "ghost primary": "rgb(195, 201, 251) | undefined | transparent | undefined | rgba(129, 140, 248, 0.1)",
        "glass primary": "rgb(194, 199, 251) | rgba(255, 255, 255, 0.37) | rgba(18, 18, 18, 0.1) | rgba(255, 255, 255, 0.37) | rgba(18, 18, 18, 0.2)",
        "outline neutral": "#fff | rgb(135, 135, 135) | transparent | rgba(255, 255, 255, 0.7) | rgba(255, 255, 255, 0.1)",
        "outline primary": "rgb(194, 199, 251) | #818CF8 | transparent | rgb(136, 141, 195) | rgba(129, 140, 248, 0.1)",
        "solid success": "rgba(0, 0, 0, 0.87) | undefined | #66bb6a | undefined | rgb(119, 178, 122)",
        "text neutral": "rgb(205, 205, 205) | undefined | transparent | undefined | rgba(97, 97, 97, 0.1)",
      },
      "light at 4.5": {
        "ghost primary": "rgb(69, 71, 168) | undefined | transparent | undefined | rgba(99, 102, 241, 0.1)",
        "glass primary": "rgb(95, 97, 231) | rgba(0, 0, 0, 0.42) | rgba(255, 255, 255, 0.1) | rgba(0, 0, 0, 0.42) | rgba(255, 255, 255, 0.2)",
        "outline neutral": "rgba(0, 0, 0, 0.87) | rgb(145, 145, 145) | transparent | rgba(0, 0, 0, 0.6) | rgba(0, 0, 0, 0.1)",
        "outline primary": "rgb(95, 97, 231) | #6366F1 | transparent | rgb(69, 71, 168) | rgba(99, 102, 241, 0.1)",
        "solid success": "#fff | undefined | #2e7d32 | undefined | #1b5e20",
        "text neutral": "rgb(67, 67, 67) | undefined | transparent | undefined | rgba(97, 97, 97, 0.1)",
      },
      "light at 7": {
        "ghost primary": "rgb(69, 71, 168) | undefined | transparent | undefined | rgba(99, 102, 241, 0.1)",
        "glass primary": "rgb(71, 73, 173) | rgba(0, 0, 0, 0.42) | rgba(255, 255, 255, 0.1) | rgba(0, 0, 0, 0.42) | rgba(255, 255, 255, 0.2)",
        "outline neutral": "rgba(0, 0, 0, 0.87) | rgb(145, 145, 145) | transparent | rgba(0, 0, 0, 0.6) | rgba(0, 0, 0, 0.1)",
        "outline primary": "rgb(71, 73, 173) | #6366F1 | transparent | rgb(69, 71, 168) | rgba(99, 102, 241, 0.1)",
        "solid success": "#fff | undefined | rgb(36, 100, 40) | undefined | #1b5e20",
        "text neutral": "rgb(67, 67, 67) | undefined | transparent | undefined | rgba(97, 97, 97, 0.1)",
      },
    }
  `);
});
