import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { loader, type Monaco } from '@monaco-editor/react';
import type { Environment } from 'monaco-editor';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { configureCodeEditor, registerEditorThemes } from '../CodeEditor.monaco';
import { EditorToolbar } from '../CodeEditorToolbar';
import type { CodeEditorCopy } from '../../../../copy';

it('gives Monaco every token as six hex digits, a shade the theme\'s contrast moved too', () => {
  const defineTheme = vi.fn();
  registerEditorThemes({ editor: { defineTheme } } as unknown as Monaco, Object.assign(createTheme(), { contrast: { text: 12 } }));
  const inks = defineTheme.mock.calls.flatMap(([, { rules }]) => rules.map(({ foreground }: { foreground: string }) => foreground));
  expect(inks.length).toBeGreaterThan(7);
  for (const ink of inks) expect(ink).toMatch(/^[\da-f]{6}$/iu);
});

it('draws the wrap button in the brand only while the lines wrap', () => {
  const off = { readOnly: false, isCopied: false, isFullscreen: false, onFormat: vi.fn(), onCopy: vi.fn(), onWrapToggle: vi.fn(), onFullscreenToggle: vi.fn() };
  for (const isWrapped of [true, false]) render(createElement(EditorToolbar, { ...off, copy: {} as CodeEditorCopy, language: 'sql', isWrapped, dataTestId: String(isWrapped) }));
  const [on, idle] = ['true', 'false'].map((id) => getComputedStyle(screen.getByTestId(`${id}-wrap-btn`)).color);
  expect(on).not.toBe(idle);
});

describe('configureCodeEditor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (self as unknown as { MonacoEnvironment?: Environment }).MonacoEnvironment;
  });

  it("calls loader.config with the host's monaco instance", () => {
    const configSpy = vi.spyOn(loader, 'config');
    const monaco = {} as Monaco;
    const getWorker: NonNullable<Environment['getWorker']> = vi.fn();

    configureCodeEditor({ monaco, getWorker });

    // This is what stops @monaco-editor/react's default loader fetching its
    // own Monaco copy from cdn.jsdelivr.net at runtime (FUT-2697): once the
    // loader holds a monaco instance, `loader.init()` resolves with it
    // directly instead of injecting a <script> tag.
    expect(configSpy).toHaveBeenCalledWith({ monaco });
  });

  it('sets self.MonacoEnvironment.getWorker to the given factory', () => {
    const monaco = {} as Monaco;
    const getWorker: NonNullable<Environment['getWorker']> = vi.fn();

    configureCodeEditor({ monaco, getWorker });

    const env = (self as unknown as { MonacoEnvironment?: Environment }).MonacoEnvironment;
    expect(env?.getWorker).toBe(getWorker);
  });
});
