import type { Theme } from '@mui/material/styles/index.js';
import { loader, type Monaco } from '@monaco-editor/react';
import type { editor, Environment } from 'monaco-editor';

import { bracketInks, heldChrome, monacoWordInks, syntaxInks } from './CodeEditor.inks';
import { rgbaValues } from '../../../tokens/hold-contrast';
import { uiInk, type UiInk } from '../../../tokens/ui-ink';

type EditorChrome = UiInk['codeEditor']['light'];

export interface ConfigureCodeEditorOptions {
  /**
   * The `monaco-editor` module the host's own bundler resolved, e.g.
   * `import * as monaco from 'monaco-editor'`. Handing it to the loader is
   * what stops `@monaco-editor/react` fetching its own copy from
   * `cdn.jsdelivr.net` at runtime — see `loader.config` below.
   */
  monaco: Monaco;
  /**
   * Monaco's web-worker factory. The package cannot supply this itself: wiring
   * a worker needs a bundler-specific import (Vite's `?worker` suffix, or the
   * equivalent in another bundler), and this package is built by tsup/esbuild,
   * which does not understand that suffix. The host's own Vite (or other)
   * entry point builds this from its own worker imports and passes it here.
   */
  getWorker: NonNullable<Environment['getWorker']>;
}

/**
 * Points `@monaco-editor/react` at the host's own installed Monaco instead of
 * its default CDN loader, and wires up Monaco's web workers.
 *
 * Bundler-agnostic on purpose: it takes the resolved `monaco` module and a
 * `getWorker` factory rather than importing either itself, so it can be
 * called from any Vite (or other bundler) entry point — see `CodeEditor.md`
 * for the Storybook preview and host snippets that call it.
 *
 * Call this once, before the first `CodeEditor` mounts (a Vite entry point's
 * module scope runs once, which is early enough).
 */
export const configureCodeEditor = ({ monaco, getWorker }: ConfigureCodeEditorOptions): void => {
  loader.config({ monaco });
  (self as unknown as { MonacoEnvironment: Environment }).MonacoEnvironment = { getWorker };
};

/** Monaco's colour keys, filled from one mode's chrome. */
const chromeColors = (chrome: EditorChrome) => ({
  'editor.background': chrome.background,
  'editor.foreground': hexOf(chrome.foreground),
  'editor.lineHighlightBackground': chrome.lineHighlight,
  'editorLineNumber.foreground': hexOf(chrome.lineNumber),
  // The number of an empty last line, which Monaco otherwise draws at 40% of the line number's.
  'editorLineNumber.dimmedForeground': hexOf(chrome.lineNumber),
  'editorIndentGuide.background': chrome.gutterBorder,
  'editor.selectionBackground': chrome.selection,
});

/** Monaco reads hex alone, so a shade the hold moved (`rgb()`) is written as hex. One left as typed stays as typed. */
const hexOf = (color: string): string => {
  if (!color.startsWith('rgb')) return color;
  const [r = 0, g = 0, b = 0] = rgbaValues(color);
  return `#${[r, g, b].map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;
};

const customTheme = (theme: Theme, scheme: 'light' | 'dark') => {
  const chrome = heldChrome(theme, uiInk(theme).codeEditor[scheme]);
  const syntax = syntaxInks(theme, scheme, chrome);
  const words = { ...syntax, ...monacoWordInks(theme, scheme, chrome) };
  return {
    base: scheme === 'dark' ? ('vs-dark' as const) : ('vs' as const),
    inherit: true,
    rules: Object.entries(words).map(([token, ink]) => ({
      token,
      foreground: hexOf(ink).slice(1),
      ...(token === 'comment' && { fontStyle: 'italic' }),
    })),
    colors: {
      ...chromeColors(chrome),
      ...Object.fromEntries(Object.entries(bracketInks(theme, scheme, chrome)).map(([name, ink]) => [`editorBracketHighlight.${name}`, hexOf(ink)])),
    },
  };
};

// Main component
const AUTO_FORMAT_DELAY_MS = 100;

/** Runs before Monaco draws its first editor: a theme it does not know yet is drawn as its plain white `vs`. */
export const registerEditorThemes = (monaco: Monaco, theme: Theme) => {
  monaco.editor.defineTheme('custom-light', customTheme(theme, 'light'));
  monaco.editor.defineTheme('custom-dark', customTheme(theme, 'dark'));
};

// Best-effort: a Monaco build without the TypeScript worker (as in jsdom) throws
// here, and the editor is still usable without it.
export const configureTypeScriptDefaults = (monaco: Monaco) => {
  try {
    const tsLanguage = monaco.languages
      .getLanguages()
      .find((language) => language.id === 'typescript');

    if (!tsLanguage) return;

    monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
      target: monaco.languages.typescript.ScriptTarget.ES2020,
      allowNonTsExtensions: true,
      moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
      module: monaco.languages.typescript.ModuleKind.CommonJS,
      noEmit: true,
      esModuleInterop: true,
      jsx: monaco.languages.typescript.JsxEmit.React,
      reactNamespace: 'React',
      allowJs: true,
      typeRoots: ['node_modules/@types'],
    });

    monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
      noSemanticValidation: false,
      noSyntaxValidation: false,
      noSuggestionDiagnostics: true,
    });
  } catch {
    // Silently handle any TypeScript configuration errors in test environments
  }
};

export const scheduleAutoFormat = (mountedEditor: editor.IStandaloneCodeEditor, enabled: boolean) => {
  if (!enabled) return;

  window.setTimeout(() => {
    mountedEditor.getAction('editor.action.formatDocument')?.run();
  }, AUTO_FORMAT_DELAY_MS);
};

export const registerSaveShortcut = (
  mountedEditor: editor.IStandaloneCodeEditor,
  monaco: Monaco,
  onSave?: (value: string) => void,
) => {
  mountedEditor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
    onSave?.(mountedEditor.getValue());
  });
};

// 'auto' follows the MUI palette; otherwise the caller's choice wins.
export const resolveEditorTheme = (themeProp: string, paletteMode: string) => {
  const wantsDark = themeProp === 'auto' ? paletteMode === 'dark' : themeProp === 'dark';

  return wantsDark ? 'custom-dark' : 'custom-light';
};

// Monaco's options object. Only the first five entries vary with our props; the
// rest are fixed editor preferences.
