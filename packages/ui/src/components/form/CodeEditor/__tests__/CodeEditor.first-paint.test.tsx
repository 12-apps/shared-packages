import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { loader, type Monaco } from '@monaco-editor/react';
import { render, screen, waitFor } from '@testing-library/react';
// @ts-expect-error -- Monaco ships no types for the module that holds its two base themes.
import { vs, vs_dark } from 'monaco-editor/esm/vs/editor/standalone/common/themes.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { CodeEditorCopy } from '../../../../copy';
import { CODE_EDITOR_CHROME, MONACO_INKS } from '../../../../tokens/ink.core';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { CodeEditor } from '../CodeEditor';
import { registerEditorThemes } from '../CodeEditor.monaco';
import { EditorToolbar } from '../CodeEditorToolbar';

interface EditorThemeData { rules: { token: string; foreground?: string }[]; colors: Record<string, string> }
const FOUR_BRACKETS = ['foreground1', 'foreground2', 'foreground3', 'unexpectedBracket.foreground'];

const themeOf = (scheme: 'light' | 'dark', text?: number): EditorThemeData => {
  const defineTheme = vi.fn();
  registerEditorThemes({ editor: { defineTheme } } as unknown as Monaco, createTheme({ contrast: { text } }));
  return defineTheme.mock.calls.find(([name]) => name === `custom-${scheme}`)?.[1];
};

/** A Monaco that writes down what it was asked, in order. */
const recordingMonaco = (log: (call: string) => void) => {
  const instance = new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => ({ dispose: vi.fn(), run: vi.fn() })) });
  const editor = {
    defineTheme: (name: string) => log(`define ${name}`),
    create: () => (log('create'), instance),
    setTheme: vi.fn(), getModel: () => null, createModel: () => ({}), setModelLanguage: vi.fn(), onDidChangeMarkers: vi.fn(),
  };
  return { editor, languages: { getLanguages: () => [] }, KeyMod: {}, KeyCode: {}, Uri: { parse: String } } as unknown as Monaco;
};

/** The loader keeps the first Monaco it was given, so every case here asks the same one. */
const log = vi.fn<(call: string) => void>();
const calls = () => log.mock.calls.flat();
loader.config({ monaco: recordingMonaco(log) });
beforeEach(() => void log.mockClear());

it('gives Monaco its themes before the first editor is drawn', async () => {
  render(<CodeEditor copy={{} as CodeEditorCopy} language="sql" value="" placeholder="select 1" />);
  await waitFor(() => expect(calls()).toContain('create'));
  expect(calls().slice(0, 3)).toEqual(['define custom-light', 'define custom-dark', 'create']);
});

it('gives an open editor the inks of a theme that changes under it', async () => {
  const at = (contrast: number) => (
    <ThemeProvider theme={createTheme({ contrast: { text: contrast } })}>
      <CodeEditor copy={{} as CodeEditorCopy} language="sql" value="select 1" />
    </ThemeProvider>
  );
  const { rerender } = render(at(4.5));
  await waitFor(() => expect(calls()).toContain('create'));
  const before = calls().length;
  rerender(at(7));
  await waitFor(() => expect(calls().slice(before)).toEqual(['define custom-light', 'define custom-dark']));
});

describe.each([['light', vs], ['dark', vs_dark]] as const)('the %s editor theme', (scheme, base: EditorThemeData) => {
  const { background, lineHighlight } = CODE_EDITOR_CHROME[scheme];
  const lines = [background, lineHighlight];

  it('holds every word, the ones Monaco\'s own theme colours too', () => {
    const inks = new Map([...base.rules, ...themeOf(scheme).rules].flatMap(({ token, foreground }) => (token && foreground ? [[token, foreground]] : [])));
    expect(inks.size).toBeGreaterThan(35);
    const low = [...inks].filter(([, ink]) => worstRatio(`#${ink}`, lines, 4.5) < 4.5);
    expect(low).toEqual([]);
  });

  it.each([4.5, 7])('holds the line numbers at a declared %d, the dimmed one of an empty last line too', (contrast) => {
    const { colors } = themeOf(scheme, contrast);
    for (const name of ['foreground', 'dimmedForeground']) {
      expect(worstRatio(colors[`editorLineNumber.${name}`] ?? background, lines, contrast), name).toBeGreaterThanOrEqual(contrast);
    }
  });

  it.each([3, 7])('holds the words it colours itself at a declared %d', (contrast) => {
    const inks = themeOf(scheme, contrast).rules.map(({ foreground }) => `#${foreground}`);
    expect(inks.filter((ink) => worstRatio(ink, lines, contrast) < contrast)).toEqual([]);
  });

  it('states the bracket colours, held on the line and on the box of a matched pair', () => {
    const grounds = [...lines, ...paintedOver([MONACO_INKS.matchWash], lines)];
    const { colors } = themeOf(scheme);
    for (const name of FOUR_BRACKETS) expect(worstRatio(colors[`editorBracketHighlight.${name}`] ?? background, grounds, 4.5), name).toBeGreaterThanOrEqual(4.5);
  });
});

describe('the toolbar', () => {
  const toolbar = (mode: 'light' | 'dark') => {
    const act = { onFormat: vi.fn(), onCopy: vi.fn(), onWrapToggle: vi.fn(), onFullscreenToggle: vi.fn() };
    const theme = createTheme({ palette: { mode } });
    render(
      <ThemeProvider theme={theme}>
        <EditorToolbar {...act} copy={{} as CodeEditorCopy} language="typescript" readOnly={false} isWrapped isCopied={false} isFullscreen={false} dataTestId="editor" />
      </ThemeProvider>,
    );
    return theme;
  };

  it('gives the actions a line of their own where the frame is narrow', () => {
    toolbar('light');
    const badges = screen.getByTestId('editor-language-badge').parentElement as HTMLElement;
    expect(getComputedStyle(screen.getByTestId('editor-toolbar')).flexWrap).toBe('wrap');
    expect(getComputedStyle(badges)).toMatchObject({ width: 'min-content', flexGrow: '1' });
  });

  it.each(['light', 'dark'] as const)('holds the wrap glyph at 3 over two ripples of its button, %s', (mode) => {
    const { paper } = toolbar(mode).palette.background;
    const button = screen.getByTestId('editor-wrap-btn');
    const glyph = button.querySelector('svg') as SVGElement;
    const atRest = getComputedStyle(button).color;
    button.classList.add('Mui-focusVisible');
    const ripple = atRest.replace('rgb(', 'rgba(').replace(')', ', 0.3)');
    const wash = atRest.replace('rgb(', 'rgba(').replace(')', ', 0.08)');
    const ground = [wash, ripple, ripple].reduce((under, layer) => paintedOver([layer], under), [paper]);
    expect(worstRatio(getComputedStyle(glyph).color, ground, 3)).toBeGreaterThanOrEqual(3);
    expect(getComputedStyle(button).color).toBe(atRest);
    expect(getComputedStyle(glyph).zIndex).toBe('1');
  });
});
