import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CODE_EDITOR_DEFAULT_HEIGHT, CODE_EDITOR_MIN_HEIGHT, editorHeight, editorLines, gutterWidth } from './CodeEditor.metrics';
import { CodeEditor } from './CodeEditor.native';
import type { CodeEditorProps } from './CodeEditor.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PT_BR_CODE_EDITOR_COPY as copy } from '../../../pt-BR.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { CODE_EDITOR_CHROME } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';

const code = 'const a = 1;\nconst b = 2;\n\nexport { a, b };';

const editor = (props: Partial<CodeEditorProps> = {}) => <CodeEditor copy={copy} language="typescript" value={code} {...props} />;

/** The line numbers the gutter draws, in order. */
const numbers = (): string[] => screen.queryAllByText(/^\d+$/).map((node) => node.textContent ?? '');

/** Waits for a node to be gone: an absence is only proven once React has settled. */
const absent = (testId: string): Promise<void> => waitFor(() => expect(screen.queryByTestId(testId)).toBeNull());

/** The clipboard a browser has; a device has none. */
const withClipboard = (writeText: (text: string) => Promise<void>): void => {
  vi.stubGlobal('navigator', { ...globalThis.navigator, clipboard: { writeText } });
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('CodeEditor (native)', () => {
  it('takes a line of its own in an inline Form, as the web block does', () => {
    expect((CodeEditor as InlineLevel).inlineLevel).toBe(false);
  });

  it('answers to the web test ids, and to testID and data-testid', () => {
    const { unmount } = render(editor());
    expect(screen.getByTestId('code-editor')).toBeTruthy();
    expect(screen.getByTestId('code-editor-toolbar')).toBeTruthy();
    expect(screen.getByTestId('code-editor-editor-wrapper')).toBeTruthy();
    unmount();
    render(
      <>
        {editor({ dataTestId: 'sql' })}
        {editor({ testID: 'native' })}
        {editor({ 'data-testid': 'story' })}
      </>,
    );
    for (const id of ['sql', 'native', 'story']) {
      expect(screen.getByTestId(id)).toBeTruthy();
      expect(screen.getByTestId(`${id}-language-badge`)).toHaveTextContent('typescript');
    }
  });

  it('numbers every line, the empty one too, and none without lineNumbers', () => {
    const { unmount } = render(editor());
    expect(numbers()).toEqual(['1', '2', '3', '4']);
    unmount();
    render(editor({ lineNumbers: false }));
    expect(numbers()).toEqual([]);
  });

  it('hands each edit to onChange and numbers the lines it adds', () => {
    const onChange = vi.fn();
    render(editor({ value: 'a', onChange }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a\nb\nc' } });
    expect(onChange).toHaveBeenCalledWith('a\nb\nc');
    expect(numbers()).toEqual(['1', '2', '3']);
  });

  it('takes a new value from the caller', () => {
    const { rerender } = render(editor({ value: 'one' }));
    rerender(editor({ value: 'one\ntwo' }));
    expect(screen.getByRole('textbox')).toHaveValue('one\ntwo');
  });

  it('shows the placeholder only while empty', async () => {
    const { rerender } = render(editor({ value: '', placeholder: 'Escreva o código' }));
    expect(screen.getByTestId('code-editor-placeholder')).toHaveTextContent('Escreva o código');
    rerender(editor({ value: 'x', placeholder: 'Escreva o código' }));
    await absent('code-editor-placeholder');
  });

  it('is read-only when asked, and says so in the toolbar', () => {
    render(editor({ readOnly: true }));
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
    expect(screen.getByText(copy.readOnly)).toBeTruthy();
  });

  it('draws no toolbar with showToolbar off, and no format button ever', async () => {
    const { unmount } = render(editor());
    await absent('code-editor-format-btn');
    unmount();
    render(editor({ showToolbar: false }));
    await absent('code-editor-toolbar');
  });

  it('toggles the wrap, its name saying what a press does', () => {
    render(editor());
    const wrap = screen.getByTestId('code-editor-wrap-btn');
    expect(wrap).toHaveAttribute('aria-label', copy.enableWrap);
    fireEvent.click(wrap);
    expect(wrap).toHaveAttribute('aria-label', copy.disableWrap);
    expect(wrap).toHaveAttribute('aria-pressed', 'true');
    expect(numbers()).toEqual(['1', '2', '3', '4']);
  });

  it('starts wrapped with wordWrap', () => {
    render(editor({ wordWrap: true }));
    expect(screen.getByTestId('code-editor-wrap-btn')).toHaveAttribute('aria-label', copy.disableWrap);
  });

  it('copies the text, says so for two seconds, and has no copy button without a clipboard', async () => {
    const { unmount } = render(editor());
    await absent('code-editor-copy-btn');
    unmount();

    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    withClipboard(writeText);
    render(editor());
    const button = screen.getByTestId('code-editor-copy-btn');
    expect(button).toHaveAttribute('aria-label', copy.copyToClipboard);
    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith(code);
    expect(button).toHaveAttribute('aria-label', copy.copied);
    act(() => vi.advanceTimersByTime(2000));
    expect(button).toHaveAttribute('aria-label', copy.copyToClipboard);
  });

  it('stays as it was when the clipboard refuses', async () => {
    withClipboard(() => Promise.reject(new Error('denied')));
    render(editor());
    await act(async () => {
      fireEvent.click(screen.getByTestId('code-editor-copy-btn'));
      await Promise.resolve();
    });
    expect(screen.getByTestId('code-editor-copy-btn')).toHaveAttribute('aria-label', copy.copyToClipboard);
  });

  it('goes fullscreen with its toolbar, and leaves by its button', () => {
    render(editor());
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    const exit = screen.getByTestId('code-editor-fullscreen-btn');
    expect(exit).toHaveAttribute('aria-label', copy.exitFullscreen);
    expect(screen.getAllByTestId('code-editor')).toHaveLength(1);
    fireEvent.click(exit);
    expect(screen.getByTestId('code-editor-fullscreen-btn')).toHaveAttribute('aria-label', copy.enterFullscreen);
  });

  it('leaves fullscreen on Escape, as Back on a device', () => {
    // React Native routes Escape (and Android's Back) through `onRequestClose`;
    // react-native-web listens for `keyup` on the document.
    render(editor());
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    expect(screen.getByTestId('code-editor-fullscreen-btn')).toHaveAttribute('aria-label', copy.enterFullscreen);
  });

  it('keeps the text typed in fullscreen when it leaves', () => {
    render(editor({ value: 'a' }));
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a\nb' } });
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    expect(screen.getByRole('textbox')).toHaveValue('a\nb');
  });

  it("draws the web editor's colours, auto following the theme's mode", () => {
    const { unmount } = render(editor());
    expect(screen.getByTestId('code-editor-editor-wrapper')).toHaveStyle({ backgroundColor: CODE_EDITOR_CHROME.light.background });
    expect(screen.getByRole('textbox')).toHaveStyle({ color: CODE_EDITOR_CHROME.light.foreground });
    unmount();

    const { unmount: unmountDark } = render(<UiProvider theme={createUiTheme({ mode: 'dark' })}>{editor()}</UiProvider>);
    expect(screen.getByTestId('code-editor-editor-wrapper')).toHaveStyle({ backgroundColor: CODE_EDITOR_CHROME.dark.background });
    unmountDark();

    render(<UiProvider theme={createUiTheme({ mode: 'dark' })}>{editor({ theme: 'light' })}</UiProvider>);
    expect(screen.getByTestId('code-editor-editor-wrapper')).toHaveStyle({ backgroundColor: CODE_EDITOR_CHROME.light.background });
  });

  it('is as tall as asked, in dp or px, and never under the floor', () => {
    const { rerender } = render(editor());
    const body = () => screen.getByTestId('code-editor-editor-wrapper');
    expect(body()).toHaveStyle({ height: `${CODE_EDITOR_DEFAULT_HEIGHT}px` });
    rerender(editor({ height: '320px' }));
    expect(body()).toHaveStyle({ height: '320px' });
    rerender(editor({ height: 260 }));
    expect(body()).toHaveStyle({ height: '260px' });
    rerender(editor({ height: 120 }));
    expect(body()).toHaveStyle({ height: `${CODE_EDITOR_MIN_HEIGHT}px` });
  });
});

describe('CodeEditor metrics', () => {
  it('reads a height in dp or px, and falls back on anything else', () => {
    expect(editorHeight(undefined)).toBe(CODE_EDITOR_DEFAULT_HEIGHT);
    expect(editorHeight(300)).toBe(300);
    expect(editorHeight(' 250px ')).toBe(250);
    expect(editorHeight('250')).toBe(250);
    expect(editorHeight('25rem')).toBe(CODE_EDITOR_DEFAULT_HEIGHT);
    expect(editorHeight(Number.NaN)).toBe(CODE_EDITOR_DEFAULT_HEIGHT);
    expect(editorHeight(-1)).toBe(CODE_EDITOR_DEFAULT_HEIGHT);
  });

  it('splits lines on either line ending', () => {
    expect(editorLines('a\r\nb\nc')).toEqual(['a', 'b', 'c']);
    expect(editorLines('')).toEqual(['']);
  });

  it('widens the gutter only past two digits', () => {
    expect(gutterWidth(1, 14)).toBe(gutterWidth(99, 14));
    expect(gutterWidth(100, 14)).toBeGreaterThan(gutterWidth(99, 14));
  });
});
