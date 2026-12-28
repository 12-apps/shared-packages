import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { alpha } from '../../../tokens/color';
import { CODE_EDITOR_CHROME } from '../../../tokens/ink.core';
import { laidOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { actionInk, badgeGround, badgeInk, captionInk, heldChrome, loadingInk, placeholderInk, syntaxInks } from '../CodeEditor/CodeEditor.inks';
import type { EditorTheme } from '../editor-inks';
import { activeGround, codeGround, counterInk, formatInk, hintInk, linkInk, quoteGround, textInk } from '../RichTextEditor/RichTextEditor.inks';

/** The two editors' inks, as both renderers ask for them: with MUI's theme on the web, with `UiTheme` on a device (FUT-8230). */
const themeOf = (host: 'web' | 'native', mode: 'light' | 'dark', text: number): EditorTheme =>
  Object.assign(host === 'web' ? createTheme({ palette: { mode } }) : createUiTheme({ mode }), { contrast: { text, nonText: text - 1.5 } });

const CASES = (['web', 'native'] as const).flatMap((host) =>
  (['light', 'dark'] as const).flatMap((mode) => ([4.5, 7] as const).map((asked) => [host, mode, asked] as const)),
);

const lowest = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

describe('the editors take their inks from the theme\'s contrast (FUT-8230)', () => {
  it.each(CASES)('holds the code, its numbers and the hint on the editor\'s grounds, %s %s at %s', (host, mode, asked) => {
    const theme = themeOf(host, mode, asked);
    for (const scheme of ['light', 'dark'] as const) {
      const chrome = CODE_EDITOR_CHROME[scheme];
      const lines = [chrome.background, chrome.lineHighlight];
      const { foreground, lineNumber, lineNumberActive } = heldChrome(theme, chrome);
      const inks = { ...syntaxInks(theme, scheme, chrome), foreground, lineNumber, lineNumberActive, hint: placeholderInk(theme, scheme, chrome) };
      for (const [name, ink] of Object.entries(inks)) expect(lowest(ink, lines), `${scheme} ${name}`).toBeGreaterThanOrEqual(asked);
    }
  });

  it.each(CASES)('holds the code editor\'s bar on its own layers, %s %s at %s', (host, mode, asked) => {
    const theme = themeOf(host, mode, asked);
    const { paper, default: page } = theme.palette.background;
    const frames = [paper, laidOver(page, paper, 0.95)];
    const bars = frames.map((frame) => laidOver(frame, page, 0.4));
    const badges = bars.map((bar) => laidOver(bar, theme.palette.primary.main, 0.1));
    expect(badgeGround(theme)).toBe(alpha(theme.palette.primary.main, 0.1));
    expect(lowest(badgeInk(theme), badges)).toBeGreaterThanOrEqual(asked);
    expect(lowest(captionInk(theme), bars)).toBeGreaterThanOrEqual(asked);
    expect(lowest(loadingInk(theme), frames)).toBeGreaterThanOrEqual(asked);
    for (const tone of ['default', 'primary', 'success'] as const) {
      expect(lowest(actionInk(theme, tone), bars), tone).toBeGreaterThanOrEqual(asked - 1.5);
    }
  });

  it.each(CASES)('holds the rich text\'s words, link, hint and glyphs where they stand, %s %s at %s', (host, mode, asked) => {
    const theme = themeOf(host, mode, asked);
    const { paper } = theme.palette.background;
    const { primary, success, text } = theme.palette;
    const quote = laidOver(paper, primary.main, 0.05);
    const code = laidOver(paper, text.primary, 0.08);
    const on = laidOver(paper, primary.main, 0.08);
    expect([quoteGround(theme), codeGround(theme), activeGround(theme)]).toEqual([
      alpha(primary.main, 0.05),
      alpha(text.primary, 0.08),
      alpha(primary.main, 0.08),
    ]);
    expect(lowest(textInk(theme), [paper, quote, code])).toBeGreaterThanOrEqual(asked);
    expect(lowest(linkInk(theme), [paper, quote, code])).toBeGreaterThanOrEqual(asked);
    expect(exactSeen(hintInk(theme), paper)).toBeGreaterThanOrEqual(asked);
    expect(exactSeen(counterInk(theme), paper)).toBeGreaterThanOrEqual(asked);
    expect(exactSeen(counterInk(theme, success.main), paper)).toBeGreaterThanOrEqual(asked);
    expect(exactSeen(formatInk(theme, false), paper)).toBeGreaterThanOrEqual(asked - 1.5);
    expect(exactSeen(formatInk(theme, true), on)).toBeGreaterThanOrEqual(asked - 1.5);
  });
});
