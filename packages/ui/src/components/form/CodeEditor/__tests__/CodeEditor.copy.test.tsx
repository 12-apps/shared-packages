import { act, renderHook } from '@testing-library/react';
import type { Monaco } from '@monaco-editor/react';
import type { editor } from 'monaco-editor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCodeEditor } from '../CodeEditor.hooks';

const stubClipboard = (writeText?: (text: string) => Promise<void>): void => {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText && { writeText } });
};

/** The editor's state with a Monaco mounted on it that holds `select 1`. */
const mounted = () => {
  const { result } = renderHook(() =>
    useCodeEditor({ themeProp: 'light', wordWrap: false, autoFormat: false, readOnly: false }),
  );
  const instance = { getValue: () => 'select 1', addCommand: vi.fn() } as unknown as editor.IStandaloneCodeEditor;
  const monaco = { KeyMod: {}, KeyCode: {} } as unknown as Monaco;
  act(() => result.current.handleEditorDidMount(instance, monaco));
  return result;
};

describe('CodeEditor copy', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it("copies the editor's text, says so for two seconds, then goes back", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    stubClipboard(writeText);
    const editorState = mounted();
    await act(() => editorState.current.handleCopy());
    expect(writeText.mock.calls).toEqual([['select 1']]);
    expect(editorState.current.isCopied).toBe(true);
    act(() => void vi.advanceTimersByTime(2000));
    expect(editorState.current.isCopied).toBe(false);
  });

  it.each([
    ['refuses', () => Promise.reject(new DOMException('refused', 'NotAllowedError'))],
    ['fails', () => Promise.reject(new Error('broken'))],
    ['is missing', undefined],
  ])('stays as it was when the clipboard %s', async (_, writeText) => {
    stubClipboard(writeText);
    const editorState = mounted();
    await act(() => editorState.current.handleCopy());
    expect(editorState.current.isCopied).toBe(false);
  });
});
