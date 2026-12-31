import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { errorTextInk as webInk } from './Form.ink';
import { errorTextInk as nativeInk } from './Form.ink.native';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';

const MODES = ['light', 'dark'] as const;
const FILLS = ['primary', 'success', 'inverse'] as const;

/** The error's words on the page and on each fill, on both renderers, with the red as it was typed. */
function read(primary: string, mode: 'light' | 'dark', text: number, fillName: (typeof FILLS)[number]) {
  const native = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) });
  const web = createTheme(muiThemeOptionsFrom(native));
  const { primary: brand, success } = native.palette;
  const fill = { primary: brand.main, success: success.main, inverse: native.palette.text.primary }[fillName];
  return {
    fill,
    typed: native.palette.danger.main,
    inks: { web: webInk(wordsAsTyped(web, fill)), native: nativeInk(wordsAsTyped(native, fill)) },
    page: { web: webInk(web), native: nativeInk(native) },
  };
}

describe('the error words of a form inside a filled Box (FUT-8240)', () => {
  const cases = ['#6366F1', '#F8D7A8', '#1B263B', '#2F8F83'].flatMap((primary) =>
    MODES.flatMap((mode) => [4.5, 7].flatMap((text) => FILLS.map((fill) => [primary, mode, text, fill] as const))),
  );

  it.each(cases)('are held on the fill they stand on: %s, %s, text at %s, %s', (primary, mode, text, name) => {
    const { fill, typed, inks, page } = read(primary, mode, text, name);
    const reachable = Math.min(text, Math.max(exactSeen('#ffffff', fill), exactSeen('#000000', fill)));
    for (const ink of Object.values(inks)) {
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(Math.min(reachable, 4.5) - 0.005);
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(Math.min(text, exactSeen(typed, fill)));
    }
    expect(inks.native).toBe(inks.web);
    expect(page.native).toBe(page.web);
  });
});
