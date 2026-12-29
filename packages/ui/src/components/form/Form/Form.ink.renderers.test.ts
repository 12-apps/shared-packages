import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { errorTextInk as webInk } from './Form.ink';
import { errorTextInk as nativeInk } from './Form.ink.native';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/** One host palette as each renderer's own theme. */
function inks(mode: 'light' | 'dark', paper: string, danger: string): { web: string; native: string } {
  const base = createUiTheme({ mode });
  const native: UiTheme = {
    ...base,
    palette: {
      ...base.palette,
      background: { ...base.palette.background, paper },
      // A bare MUI theme carries no `ink`, so the native one is read without it too.
      danger: { ...base.palette.danger, main: danger, ink: undefined },
    },
  };
  const web = createTheme({ palette: { mode, background: { paper }, error: { main: danger } } });
  return { web: webInk(web), native: nativeInk(native) };
}

describe('the error ink is one colour on both renderers', () => {
  it.each([
    ['light', '#ffffff', '#d32f2f'],
    ['dark', '#121212', '#f44336'],
    ['dark', '#283127', '#DF8D81'],
    ['dark', '#060606', '#db6868'],
    ['dark', '#121212', '#ffe0dc'],
    ['dark', '#f5f5f5', '#db6868'],
    ['dark', 'var(--paper)', '#f44336'],
  ] as const)('%s, paper %s, danger %s', (mode, paper, danger) => {
    const { web, native } = inks(mode, paper, danger);
    expect(native).toBe(web);
  });
});
