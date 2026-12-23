import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Keyboard, type EmitterSubscription, type KeyboardEvent, type LayoutRectangle } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CODE_EDITOR_DEFAULT_HEIGHT, CODE_EDITOR_MIN_HEIGHT, editorHeight, editorLines, gutterWidth } from './CodeEditor.metrics';
import { placeholderStyle } from './CodeEditor.look.native';
import { CodeEditor } from './CodeEditor.native';
import type { CodeEditorProps } from './CodeEditor.types.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { PT_BR_CODE_EDITOR_COPY as copy } from '../../../pt-BR.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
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

/** Hands a node the layout a device would: jsdom measures nothing. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: LayoutRectangle } }) => void };
const layOut = (node: HTMLElement, height: number): void => {
  act(() => (node as LaidOut).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height } } }));
};

/** Puts the caret at `offset` in the field, as a tap or an arrow key does. */
const caretAt = (offset: number): void => {
  const field = screen.getByRole('textbox') as HTMLTextAreaElement;
  field.setSelectionRange(offset, offset);
  fireEvent.select(field);
};

/** A window this many dp wide. */
const windowWidth = (width: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};

/** Every Pressable's props, to read the press area (`hitSlop`) jsdom does not draw. */
const pressed: Array<Record<string, unknown>> = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressed.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

/** A toolbar button's Pressable props, as last drawn. */
const pressableOf = (name: string): Record<string, unknown> | undefined => pressed.filter((props) => props.testID === `code-editor-${name}-btn`).at(-1);

/** A toolbar button's own laid-out style, flattened. */
const boxOf = (name: string): ReactNative.ViewStyle => ReactNative.StyleSheet.flatten(pressableOf(name)?.style as ReactNative.StyleProp<ReactNative.ViewStyle>) ?? {};


afterEach(() => {
  pressed.length = 0;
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

  it("draws the placeholder in the theme's secondary ink, or the editor's own when forced to the other scheme", () => {
    const light = createUiTheme({ mode: 'light' });
    const dark = createUiTheme({ mode: 'dark' });
    const empty = { value: '', placeholder: 'Escreva o código' };
    const ink = () => screen.getByTestId('code-editor-placeholder');
    const { unmount } = render(<UiProvider theme={light}>{editor(empty)}</UiProvider>);
    expect(ink()).toHaveStyle({ color: light.palette.text.secondary });
    unmount();
    const { unmount: unmountDark } = render(<UiProvider theme={dark}>{editor({ ...empty, theme: 'light' })}</UiProvider>);
    expect(ink()).toHaveStyle({ color: CODE_EDITOR_CHROME.light.lineNumber });
    unmountDark();
    render(<UiProvider theme={light}>{editor({ ...empty, theme: 'dark' })}</UiProvider>);
    expect(ink()).toHaveStyle({ color: CODE_EDITOR_CHROME.dark.lineNumber });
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

  it('gives focus back to the fullscreen button as fullscreen closes, by its toggle and by Escape', async () => {
    render(editor());
    const button = () => screen.getByTestId('code-editor-fullscreen-btn');
    fireEvent.click(button());
    fireEvent.click(button());
    await waitFor(() => expect(document.activeElement).toBe(button()));

    // Opening unmounts the inline button that had focus: the one it comes back to is new.
    fireEvent.click(button());
    fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(button()));
    expect(button()).toHaveAttribute('aria-label', copy.enterFullscreen);
  });

  it('keeps the place it leaves as tall as it was, so the screen under it does not move', () => {
    render(editor());
    layOut(screen.getByTestId('code-editor'), 480);
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    expect(screen.getByTestId('code-editor-place')).toHaveStyle({ height: '480px' });
  });

  it('lifts the fullscreen editor off the keyboard, and gives the room back when it goes', async () => {
    const WINDOW = 640;
    const KEYBOARD = 300;
    const listeners = new Map<string, (event: KeyboardEvent) => void>();
    vi.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) } as unknown as EmitterSubscription;
    });
    const keyboard = (event: 'keyboardDidShow' | 'keyboardDidHide', screenY: number): void => {
      act(() => listeners.get(event)?.({ endCoordinates: { screenX: 0, screenY, width: 360, height: WINDOW - screenY } } as KeyboardEvent));
    };
    render(editor());
    fireEvent.click(screen.getByTestId('code-editor-fullscreen-btn'));
    const layer = screen.getByTestId('code-editor-fullscreen');
    layOut(layer, WINDOW);
    expect(layer).toHaveStyle({ paddingBottom: '0px' });

    keyboard('keyboardDidShow', WINDOW - KEYBOARD);
    await waitFor(() => expect(layer).toHaveStyle({ paddingBottom: `${KEYBOARD}px` }));
    keyboard('keyboardDidHide', WINDOW);
    await waitFor(() => expect(layer).toHaveStyle({ paddingBottom: '0px' }));
  });

  it("marks the caret's line number, as Monaco does", () => {
    render(editor());
    const number = (n: string) => screen.getByText(n);
    caretAt(code.indexOf('const b'));
    expect(number('2')).toHaveStyle({ color: CODE_EDITOR_CHROME.light.lineNumberActive });
    expect(number('1')).toHaveStyle({ color: CODE_EDITOR_CHROME.light.lineNumber });
    caretAt(0);
    expect(number('1')).toHaveStyle({ color: CODE_EDITOR_CHROME.light.lineNumberActive });
    expect(number('2')).toHaveStyle({ color: CODE_EDITOR_CHROME.light.lineNumber });
  });

  it("scrolls the body to keep the caret's line in view, down and back up", () => {
    const long = Array.from({ length: 30 }, (_, index) => `line ${index + 1}`).join('\n');
    render(editor({ value: long, fontSize: 14 }));
    const scroller = [...screen.getByTestId('code-editor-editor-wrapper').querySelectorAll<HTMLElement>('*')].find(
      (node) => (node as LaidOut).__reactLayoutHandler !== undefined,
    ) as HTMLElement;
    const scrollTo = vi.fn();
    Object.assign(scroller, { scroll: scrollTo });
    layOut(scroller, 100);
    // Line 20 (index 19) at 16 + 19 * 21 = 415, so its bottom 436 shows at a scroll of 436 - 100 + 16.
    caretAt(long.indexOf('line 20'));
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 352 }));
    fireEvent.scroll(scroller, { target: { scrollTop: 352 } });
    caretAt(0);
    expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 0 }));
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('takes the width it is given, however long a line, and scrolls the code sideways inside it', () => {
    // A grid column or a narrow card sizes to its content's least width: the
    // longest line must not count, or the editor pushes the screen wider.
    render(editor({ value: 'x'.repeat(400) }));
    expect(screen.getByTestId('code-editor-code-scroller')).toHaveStyle({ width: '0px', flexGrow: '1' });
  });

  it('lays out a 40dp press box for each toolbar button', () => {
    for (const width of [320, 390, 844, 1280]) {
      windowWidth(width);
      withClipboard(() => Promise.resolve());
      const { unmount } = render(editor());
      for (const name of ['wrap', 'copy', 'fullscreen']) {
        const box = boxOf(name);
        expect(Number(box.width)).toBeGreaterThanOrEqual(TAP_FLOOR_PX);
        expect(Number(box.height)).toBeGreaterThanOrEqual(TAP_FLOOR_PX);
        expect(pressableOf(name)?.hitSlop).toBeUndefined();
      }
      unmount();
    }
  });

  it('rings the round, not the press box, on keyboard focus', () => {
    render(editor());
    const box = screen.getByTestId('code-editor-fullscreen-btn');
    const round = box.firstElementChild as HTMLElement;
    // A keyboard focus: the browser says it shows a ring.
    Object.assign(box, { matches: (selector: string) => selector === ':focus-visible' });
    fireEvent.focusIn(box);
    expect(round).toHaveStyle({ outlineWidth: '2px' });
    expect(box).toHaveStyle({ outlineWidth: '0px' });
  });

  it('lets the badges give way, never the actions', () => {
    render(editor({ readOnly: true }));
    expect(screen.getByTestId('code-editor-actions')).toHaveStyle({ flexShrink: '0' });
    expect(screen.getByTestId('code-editor-badges')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
  });

  it('keeps neighbouring press boxes apart', () => {
    withClipboard(() => Promise.resolve());
    render(editor());
    const gap = Number.parseFloat((({ columnGap, gap: all }) => columnGap || all || '0')(getComputedStyle(screen.getByTestId('code-editor-actions'))));
    expect(gap).toBeGreaterThanOrEqual(0);
    // Between two neighbours: the first's end margin, the gap and the second's start margin, less any hitSlop either reaches with.
    const names = ['wrap', 'copy', 'fullscreen'] as const;
    const margin = (box: ReactNative.ViewStyle, side: 'Start' | 'End'): number =>
      Number(box[`margin${side}`] ?? box[side === 'Start' ? 'marginLeft' : 'marginRight'] ?? box.marginHorizontal ?? box.margin ?? 0);
    const slop = (name: string): number => Number(pressableOf(name)?.hitSlop ?? 0);
    const between = names.slice(1).map((name, index) => {
      const before = names[index];
      return margin(boxOf(before), 'End') + gap + margin(boxOf(name), 'Start') - slop(before) - slop(name);
    });
    expect(Math.min(...between)).toBeGreaterThanOrEqual(0);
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

/** WCAG 2.1 AA for normal-size text: the line numbers and the placeholder are both body-size words. */
const MIN_CONTRAST = 4.5;

const SCHEMES = ['light', 'dark'] as const;

// The line numbers sit on the editor's ground, and the current one on the line band too.
describe.each(SCHEMES)("the %s editor's line numbers read", (scheme) => {
  const chrome = CODE_EDITOR_CHROME[scheme];

  it('on the editor ground and on the current-line band', () => {
    for (const ground of [chrome.background, chrome.lineHighlight]) {
      expect(getContrastRatio(chrome.lineNumber, ground)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(getContrastRatio(chrome.lineNumberActive, ground)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});

// The placeholder follows the theme, or the editor's own scheme when the caller forces the other one.
describe.each([
  { theme: 'light', editor: 'light', case: 'following the theme in light' },
  { theme: 'dark', editor: 'dark', case: 'following the theme in dark' },
  { theme: 'dark', editor: 'light', case: 'forced light in a dark theme' },
  { theme: 'light', editor: 'dark', case: 'forced dark in a light theme' },
] as const)('the placeholder reads $case', ({ theme, editor: scheme }) => {
  it('on the editor ground and on the current-line band', () => {
    const chrome = CODE_EDITOR_CHROME[scheme];
    const ink = String(placeholderStyle(createUiTheme({ mode: theme }), chrome).color);
    for (const ground of [chrome.background, chrome.lineHighlight]) {
      expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
