import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HostMessage, PageMessage } from './RichTextEditor.bridge.native';
import { ACTIVE_FORMAT_ALPHA } from './RichTextEditor.metrics';
import { RichTextEditor, type RichTextEditorProps } from './index.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { alpha } from '../../../tokens/color';
import { createUiTheme, DEFAULT_UI_THEME } from '../../../tokens/theme';

/** THE NATIVE `RichTextEditor` (FUT-7866), with `react-native-webview` and the page mocked at their boundary. */
interface ViewProps {
  source: { html: string; baseUrl: string };
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onShouldStartLoadWithRequest: (request: { url: string; navigationType: string }) => boolean;
  onRenderProcessGone: () => void;
  onContentProcessDidTerminate: () => void;
  onOpenWindow: (event: unknown) => void;
  originWhitelist: string[];
  accessibilityLabel?: string;
  'aria-describedby'?: string;
  keyboardDisplayRequiresUserAction?: boolean;
}

const device = vi.hoisted(() => ({ view: null as ViewProps | null, injected: [] as string[], mounts: 0 }));

vi.mock('react-native-webview', async () => {
  const react = await import('react');
  return {
    WebView: react.forwardRef((props: ViewProps, ref) => {
      react.useImperativeHandle(ref, () => ({ injectJavaScript: (script: string) => device.injected.push(script) }));
      react.useEffect(() => {
        device.mounts += 1;
      }, []);
      device.view = props;
      return react.createElement('div', { 'data-testid': 'web-view' });
    }),
  };
});
type Field = { measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void };
const reveal = vi.hoisted(() => ({ fields: [] as Field[] }));
vi.mock('../../../platform/scroll-scope.native', async (actual) => ({
  ...(await actual<object>()),
  useRevealField: () => (field: Field) => reveal.fields.push(field),
}));
vi.mock('./RichTextEditor.page.native', () => ({ richTextEditorPage: () => '<html>page</html>' }));

/** What the host sent the page, decoded from each injected script. */
function sent(): HostMessage[] {
  return device.injected.map((script) => {
    const json = /receive\((".*")\); true;$/.exec(script)?.[1];
    return JSON.parse(JSON.parse(json ?? '""') as string) as HostMessage;
  });
}
const sentOf = <T extends HostMessage['type']>(type: T): Extract<HostMessage, { type: T }>[] =>
  sent().filter((message): message is Extract<HostMessage, { type: T }> => message.type === type);
const page = (message: PageMessage): void => act(() => device.view?.onMessage({ nativeEvent: { data: JSON.stringify(message) } }));

function setup(props: Partial<RichTextEditorProps> = {}, wrapper?: React.ComponentType<{ children: React.ReactNode }>) {
  const onChange = vi.fn();
  const onFocus = vi.fn();
  const onBlur = vi.fn();
  const all = { value: '<p>Hi</p>', onChange, onFocus, onBlur, ...props };
  const view = render(<RichTextEditor {...all} />, { wrapper });
  const rerender = (next: Partial<RichTextEditorProps>) => view.rerender(<RichTextEditor {...all} {...next} />);
  return { ...view, onChange, onFocus, onBlur, rerender };
}
const ready = (): void => page({ type: 'ready' });
const pressed = (key: string) => screen.getByTestId(`toolbar-${key}`).getAttribute('aria-pressed');
/** A toolbar button's drawn round and its glyph's fill, read as small-icon-action.native.test.tsx reads them. */
const roundOf = (key: string) => screen.getByTestId(`toolbar-${key}`).firstElementChild as HTMLElement;
const inkOf = (key: string) => roundOf(key).querySelector('path')?.getAttribute('fill');

beforeEach(() => {
  device.view = null;
  device.injected = [];
  device.mounts = 0;
  reveal.fields = [];
});
afterEach(() => vi.restoreAllMocks());

describe('RichTextEditor (native): the bridge', () => {
  it('sends nothing before the page is ready, then init with the props and the theme', () => {
    setup({ maxLength: 50, placeholder: 'Write', readOnly: true });
    expect(device.injected).toEqual([]);
    ready();
    const [init] = sentOf('init');
    expect(init?.init).toMatchObject({ value: '<p>Hi</p>', placeholder: 'Write', maxLength: 50, readOnly: true, disabled: false, minHeightPx: 300 });
    expect(init?.init.theme.fontSizePx).toBeGreaterThan(0);
    expect(sent()).toHaveLength(1);
  });

  it('mounts the web view and its page with the editor, before any focus or tap', () => {
    const { onFocus } = setup();
    expect(device.view).not.toBeNull();
    expect(device.view?.source.html).toBe('<html>page</html>');
    expect(screen.getByTestId('editor-toolbar')).toBeTruthy();
    expect(onFocus).not.toHaveBeenCalled();
  });

  it('loads its own page once and lets nothing navigate away from it', () => {
    setup();
    expect(device.view?.source).toEqual({ html: '<html>page</html>', baseUrl: 'about:blank' });
    expect(device.view?.onShouldStartLoadWithRequest({ url: 'about:blank', navigationType: 'other' })).toBe(true);
    expect(device.view?.onShouldStartLoadWithRequest({ url: 'https://evil.example', navigationType: 'click' })).toBe(false);
  });

  it('reports a change the person made, and never sends that value back', () => {
    const { onChange, rerender } = setup();
    ready();
    page({ type: 'change', value: '<p>Hi there</p>', length: 8 });
    expect(onChange).toHaveBeenCalledWith('<p>Hi there</p>');
    rerender({ value: '<p>Hi there</p>' });
    expect(sentOf('setValue')).toEqual([]);
  });

  it('sends a value set from outside', () => {
    const { rerender } = setup();
    ready();
    rerender({ value: '<p>New</p>' });
    expect(sentOf('setValue')).toEqual([{ type: 'setValue', value: '<p>New</p>' }]);
  });

  it('sends editability and the limit only when they change', () => {
    const { rerender } = setup({ maxLength: 10 });
    ready();
    rerender({ maxLength: 10 });
    expect(sentOf('setEditable')).toEqual([]);
    rerender({ maxLength: 10, disabled: true });
    expect(sentOf('setEditable')).toEqual([{ type: 'setEditable', readOnly: false, disabled: true }]);
    rerender({ maxLength: 20, disabled: true });
    expect(sentOf('setLimit')).toEqual([{ type: 'setLimit', maxLength: 20 }]);
  });

  it('hands the web view its name, its description, the keyboard on focus, and asks it about every address', () => {
    setup({ 'aria-label': 'Descrição', 'aria-describedby': 'field-help' });
    expect(device.view?.accessibilityLabel).toBe('Descrição');
    expect(device.view?.['aria-describedby']).toBe('field-help');
    expect(device.view?.keyboardDisplayRequiresUserAction).toBe(false);
    expect(device.view?.originWhitelist).toEqual(['*']);
    expect(typeof device.view?.onOpenWindow).toBe('function');
    expect(device.view?.onOpenWindow({ nativeEvent: { targetUrl: 'https://evil.example' } })).toBeUndefined();
  });

  it('sends the theme again only when it changes', () => {
    const dark = createUiTheme({ mode: 'dark' });
    let theme = createUiTheme({ mode: 'light' });
    const Themed = ({ children }: { children: React.ReactNode }) => <UiThemeContext.Provider value={theme}>{children}</UiThemeContext.Provider>;
    const { rerender } = setup({}, Themed);
    ready();
    rerender({ placeholder: 'Same theme' });
    expect(sentOf('setTheme')).toEqual([]);
    theme = dark;
    rerender({ placeholder: 'Dark theme' });
    const [message] = sentOf('setTheme');
    expect(sentOf('setTheme')).toHaveLength(1);
    expect(message?.theme).not.toEqual(sentOf('init')[0]?.init.theme);
  });

  it('tells the caller once per page message, under StrictMode too', () => {
    const { onChange, onFocus, onBlur } = setup({}, React.StrictMode);
    ready();
    page({ type: 'focus' });
    page({ type: 'height', height: 500, caretBottom: 200 });
    page({ type: 'change', value: '<p>Once</p>', length: 4 });
    page({ type: 'blur' });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(reveal.fields).toHaveLength(1);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('takes two changes in one batch, never updating the parent while it draws', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const seen: string[] = [];
    function Parent() {
      const [value, setValue] = React.useState('<p>Hi</p>');
      seen.push(value);
      return <RichTextEditor value={value} onChange={setValue} maxLength={10} />;
    }
    render(<Parent />);
    ready();
    act(() => {
      device.view?.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'change', value: '<p>A</p>', length: 1 }) } });
      device.view?.onMessage({ nativeEvent: { data: JSON.stringify({ type: 'change', value: '<p>AB</p>', length: 2 }) } });
    });
    expect(errors).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('<p>AB</p>');
    expect(screen.getByTestId('editor-counter').textContent).toContain('2');
    expect(sentOf('setValue')).toEqual([]);
  });

  it('ignores a message outside the contract', () => {
    const { onChange } = setup();
    ready();
    act(() => device.view?.onMessage({ nativeEvent: { data: '{"type":"change","value":3}' } }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('RichTextEditor (native): the toolbar', () => {
  it('draws the web default buttons, and the ones switched on', () => {
    setup({ toolbar: { bold: false, quote: true } });
    expect(screen.queryAllByTestId('toolbar-bold')).toHaveLength(0);
    expect(screen.getByTestId('toolbar-italic')).toBeTruthy();
    expect(screen.getByTestId('toolbar-quote')).toBeTruthy();
    expect(screen.queryAllByTestId('toolbar-image')).toHaveLength(0);
  });

  it('sends a format, and says which toggles are on from the page selection', () => {
    setup();
    ready();
    fireEvent.click(screen.getByTestId('toolbar-bold'));
    expect(sentOf('format')).toEqual([{ type: 'format', format: 'bold' }]);
    expect(pressed('bold')).toBe('false');
    page({ type: 'selection', active: ['bold', 'link'], collapsed: true });
    expect(pressed('bold')).toBe('true');
    expect(pressed('link')).toBeNull();
    const { palette } = DEFAULT_UI_THEME;
    expect(roundOf('bold').style.backgroundColor).toBe(alpha(palette.primary.main, ACTIVE_FORMAT_ALPHA));
    expect(roundOf('italic').style.backgroundColor).toBe('');
  });

  it('inks an on glyph primary, an off one active, and every one disabled while the toolbar is off', () => {
    const { palette } = DEFAULT_UI_THEME;
    const { rerender } = setup();
    ready();
    page({ type: 'selection', active: ['bold'], collapsed: true });
    expect(inkOf('bold')).toBe(palette.primary.main);
    expect(inkOf('italic')).toBe(palette.action.active);
    rerender({ disabled: true });
    expect(inkOf('bold')).toBe(palette.action.disabled);
  });

  it('keeps the buttons off until the page is ready, and while read-only', () => {
    const { rerender } = setup();
    fireEvent.click(screen.getByTestId('toolbar-italic'));
    ready();
    rerender({ readOnly: true });
    fireEvent.click(screen.getByTestId('toolbar-italic'));
    expect(sentOf('format')).toEqual([]);
  });

  it('asks for a link starting at https:// and sends the answer', () => {
    setup();
    ready();
    fireEvent.click(screen.getByTestId('toolbar-link'));
    const field = screen.getByTestId('editor-prompt-input') as HTMLInputElement;
    expect(field.value).toBe('https://');
    fireEvent.change(field, { target: { value: 'https://12apps.com' } });
    fireEvent.click(screen.getByTestId('editor-prompt-confirm'));
    expect(sentOf('link')).toEqual([{ type: 'link', url: 'https://12apps.com' }]);
    expect(screen.queryAllByTestId('editor-prompt-input')).toHaveLength(0);
  });

  it('sends nothing for a cancelled or empty image prompt', () => {
    setup({ toolbar: { image: true } });
    ready();
    fireEvent.click(screen.getByTestId('toolbar-image'));
    expect((screen.getByTestId('editor-prompt-input') as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByTestId('editor-prompt-confirm'));
    fireEvent.click(screen.getByTestId('toolbar-image'));
    fireEvent.change(screen.getByTestId('editor-prompt-input'), { target: { value: 'https://img.example/a.png' } });
    fireEvent.click(screen.getByTestId('editor-prompt-cancel'));
    expect(sentOf('image')).toEqual([]);
  });
});

describe('RichTextEditor (native): counter, limit, size and focus', () => {
  it('shows no counter until the page counts, then n/max, red past four fifths', () => {
    setup({ maxLength: 10 });
    ready();
    expect(screen.queryAllByTestId('editor-counter')).toHaveLength(0);
    page({ type: 'length', length: 2 });
    const ink = () => getComputedStyle(screen.getByTestId('editor-counter')).color;
    expect(screen.getByTestId('editor-counter').textContent).toBe('2/10');
    const calm = ink();
    page({ type: 'change', value: '<p>123456789</p>', length: 9 });
    expect(screen.getByTestId('editor-counter').textContent).toBe('9/10');
    expect(ink()).not.toBe(calm);
  });

  it('says the limit was reached until an input is accepted', () => {
    setup({ maxLength: 10 });
    ready();
    page({ type: 'length', length: 10 });
    page({ type: 'limit' });
    expect(screen.getByTestId('editor-limit-reached')).toBeTruthy();
    expect(screen.getByTestId('editor-limit-status').textContent).not.toBe('');
    page({ type: 'change', value: '<p>a</p>', length: 1 });
    expect(screen.queryAllByTestId('editor-limit-reached')).toHaveLength(0);
    expect(screen.getByTestId('editor-limit-status').textContent).toBe('');
  });

  it('grows with its content, never below its least height', () => {
    setup({ height: 120 });
    ready();
    const box = () => screen.getByTestId('web-view').parentElement as HTMLElement;
    expect(box().style.height).toBe('120px');
    page({ type: 'height', height: 400, caretBottom: null });
    expect(box().style.height).toBe('400px');
    page({ type: 'height', height: 40, caretBottom: null });
    expect(box().style.height).toBe('120px');
  });

  it('reports focus and blur, and rings the frame while focused', () => {
    const { onFocus, onBlur } = setup();
    ready();
    const edge = () => getComputedStyle(screen.getByTestId('rich-text-editor')).borderTopColor;
    const rest = edge();
    page({ type: 'focus' });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(edge()).not.toBe(rest);
    page({ type: 'blur' });
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(edge()).toBe(rest);
  });

  it('starts over from the props when the page loads again', () => {
    const { rerender } = setup();
    ready();
    rerender({ value: '<p>Later</p>' });
    ready();
    expect(sentOf('init').map((message) => message.init.value)).toEqual(['<p>Hi</p>', '<p>Later</p>']);
  });

  it.each(['onRenderProcessGone', 'onContentProcessDidTerminate'] as const)(
    'mounts a new web view when the device ends its page process (%s), and inits it from the latest props',
    (handler) => {
      const { rerender } = setup();
      ready();
      rerender({ value: '<p>Typed</p>' });
      act(() => device.view?.[handler]());
      expect(device.mounts).toBe(2);
      ready();
      expect(sentOf('init').map((message) => message.init.value)).toEqual(['<p>Hi</p>', '<p>Typed</p>']);
    },
  );

  it('forgets a page whose process ended: the toolbar is off, nothing is sent, and the focus is lost once', () => {
    const { onBlur, rerender } = setup({ maxLength: 20 });
    ready();
    page({ type: 'focus' });
    act(() => device.view?.onRenderProcessGone());
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('toolbar-bold').getAttribute('aria-disabled')).toBe('true');
    const before = device.injected.length;
    rerender({ value: '<p>Later</p>', maxLength: 30, readOnly: true });
    fireEvent.click(screen.getByTestId('toolbar-bold'));
    expect(device.injected).toHaveLength(before);
    ready();
    expect(sentOf('init').at(-1)?.init).toMatchObject({ value: '<p>Later</p>', maxLength: 30, readOnly: true });
    expect(device.injected).toHaveLength(before + 1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('drops a link answered while the new page is not ready yet', () => {
    setup();
    ready();
    fireEvent.click(screen.getByTestId('toolbar-link'));
    act(() => device.view?.onRenderProcessGone());
    fireEvent.change(screen.getByTestId('editor-prompt-input'), { target: { value: 'https://12apps.com' } });
    fireEvent.click(screen.getByTestId('editor-prompt-confirm'));
    expect(sentOf('link')).toEqual([]);
  });

  it('gives a new page the text an uncontrolled editor had', () => {
    setup({ value: undefined });
    ready();
    page({ type: 'change', value: '<p>typed</p>', length: 5 });
    act(() => device.view?.onRenderProcessGone());
    ready();
    expect(sentOf('init').map((message) => message.init.value)).toEqual(['', '<p>typed</p>']);
    expect(sentOf('setValue')).toEqual([]);
  });

  it('brings the caret into view as it moves while focused, a line above its bottom', () => {
    setup();
    ready();
    page({ type: 'height', height: 500, caretBottom: 300 });
    expect(reveal.fields).toEqual([]);
    page({ type: 'focus' });
    page({ type: 'height', height: 500, caretBottom: 320 });
    expect(reveal.fields).toHaveLength(1);
    const frame = screen.getByTestId('web-view').parentElement as HTMLElement & Field;
    frame.measureInWindow = (callback) => callback(10, 100, 200, 500);
    const seen: number[][] = [];
    reveal.fields[0]?.measureInWindow((...box) => seen.push(box));
    const [x, y, width, height] = seen[0] ?? [];
    expect([x, width]).toEqual([10, 200]);
    expect(height).toBeGreaterThan(0);
    expect((y ?? 0) + (height ?? 0)).toBe(100 + 320);
  });
});
