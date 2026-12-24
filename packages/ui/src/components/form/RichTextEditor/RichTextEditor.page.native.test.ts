/**
 * The editing page the native RichTextEditor's web view draws, run in a jsdom
 * frame with its script on and `ReactNativeWebView` mocked: each command, the value
 * round-trip and the limit, driven only through the bridge's host messages.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { HostMessage, PageMessage, RichTextPageInit, RichTextToggleFormat } from './RichTextEditor.bridge.native';
import { hostScript } from './RichTextEditor.bridge.native';
import { richTextEditorPage } from './RichTextEditor.page.native';

const THEME: RichTextPageInit['theme'] = {
  text: 'rgb(1, 2, 3)',
  placeholder: 'rgb(4, 5, 6)',
  disabledText: 'rgb(7, 8, 9)',
  accent: 'rgb(10, 11, 12)',
  quoteEdge: 'rgb(13, 14, 15)',
  quoteBackground: 'rgba(13, 14, 15, 0.05)',
  codeBackground: 'rgba(1, 2, 3, 0.08)',
  fontFamily: 'Inter',
  fontSizePx: 16,
  lineHeight: 1.5,
  spacingPx: 8,
};

interface Page {
  frame: HTMLIFrameElement;
  window: Window & typeof globalThis;
  editor: HTMLElement;
  sent: PageMessage[];
  send: (message: HostMessage) => void;
  changes: () => string[];
  select: (start: Node, startOffset: number, end?: Node, endOffset?: number) => void;
  enter: (text: string) => void;
  fire: (target: EventTarget, event: Event) => void;
}

const opened: HTMLIFrameElement[] = [];

function openPage(init: Partial<RichTextPageInit> = {}): Page {
  const sent: PageMessage[] = [];
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  opened.push(frame);
  const window = frame.contentWindow as Window & typeof globalThis;
  Object.assign(window, { ReactNativeWebView: { postMessage: (raw: string) => sent.push(JSON.parse(raw) as PageMessage) } });
  window.document.open();
  window.document.write(richTextEditorPage());
  window.document.close();
  const editor = window.document.getElementById('editor') as HTMLElement;
  const send = (message: HostMessage) => {
    window.eval(hostScript(message));
  };
  const select = (start: Node, startOffset: number, end: Node = start, endOffset: number = startOffset) => {
    const range = window.document.createRange();
    range.setStart(start, startOffset);
    range.setEnd(end, endOffset);
    const selection = window.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const enter = (text: string) => {
    const selection = window.getSelection() as Selection;
    const range = selection.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType === 3) {
      (node as Text).insertData(range.startOffset, text);
      select(node, range.startOffset + text.length);
    } else {
      const added = window.document.createTextNode(text);
      range.insertNode(added);
      select(added, text.length);
    }
    editor.dispatchEvent(new window.InputEvent('input', { inputType: 'insertText', data: text, bubbles: true }));
  };
  send({
    type: 'init',
    init: { value: '', placeholder: 'Escreva', readOnly: false, disabled: false, minHeightPx: 300, theme: THEME, ...init },
  });
  const changes = () => sent.flatMap((message) => (message.type === 'change' ? [message.value] : []));
  const fire = (target: EventTarget, event: Event) => {
    target.dispatchEvent(event);
  };
  return { frame, window, editor, sent, send, changes, select, enter, fire };
}

const textOf = (view: Page, selector: string, index = 0): Text => {
  const element = view.editor.querySelectorAll(selector)[index] as Element;
  return element.firstChild as Text;
};

afterEach(() => {
  opened.splice(0).forEach((frame) => frame.remove());
});

describe('Given the page opens', () => {
  it('then it says ready, and init draws the value, theme and placeholder without a change', () => {
    const view = openPage({ value: '<p><b>hi</b><script>x()</script></p>' });

    expect(view.sent[0]).toEqual({ type: 'ready' });
    expect(view.editor.innerHTML).toBe('<p><strong>hi</strong></p>');
    expect(view.changes()).toEqual([]);
    expect(view.window.document.documentElement.style.getPropertyValue('--rte-text')).toBe('rgb(1, 2, 3)');
    expect(view.window.document.documentElement.style.getPropertyValue('--rte-min-height')).toBe('300px');
    expect(view.editor.getAttribute('data-placeholder')).toBe('Escreva');
    expect(view.editor.getAttribute('data-empty')).toBe('false');
  });

  it('then a blank value shows the placeholder and the label names the field', () => {
    const view = openPage({ value: '', label: 'Descrição' });

    expect(view.editor.getAttribute('data-empty')).toBe('true');
    expect(view.editor.getAttribute('aria-label')).toBe('Descrição');
  });

  it('then the page holds no colour of its own', () => {
    expect(richTextEditorPage()).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});

describe('Given text is selected', () => {
  it.each([
    ['bold', 'strong'],
    ['italic', 'em'],
    ['underline', 'u'],
    ['strikethrough', 's'],
  ] as const)('then %s wraps it in %s, and again unwraps it', (format: RichTextToggleFormat, tag) => {
    const subject = openPage({ value: '<p>abcd</p>' });
    subject.select(textOf(subject, 'p'), 0, textOf(subject, 'p'), 2);

    subject.send({ type: 'format', format });
    expect(subject.changes().at(-1)).toBe(`<p><${tag}>ab</${tag}>cd</p>`);

    subject.send({ type: 'format', format });
    expect(subject.changes().at(-1)).toBe('<p>abcd</p>');
  });

  it('then bold over a half-bold selection makes it all bold', () => {
    const view = openPage({ value: '<p><strong>ab</strong>cd</p>' });
    view.select(textOf(view, 'strong'), 1, view.editor.querySelector('p')?.lastChild as Node, 1);

    view.send({ type: 'format', format: 'bold' });

    expect(view.changes().at(-1)).toBe('<p><strong>abc</strong>d</p>');
  });

  it('then the selection message names the formats every selected text has', () => {
    const view = openPage({ value: '<ul><li><strong>ab</strong><em>cd</em></li></ul>' });
    view.select(textOf(view, 'strong'), 0, textOf(view, 'em'), 2);
    view.fire(view.window.document, new view.window.Event('selectionchange'));

    expect(view.sent.filter((message) => message.type === 'selection').at(-1)).toEqual({ type: 'selection', active: ['unorderedList'], collapsed: false });
  });
});

describe('Given a caret with nothing selected', () => {
  it('then bold types the next text bold, and the empty placeholder never reaches the value', () => {
    const view = openPage({ value: '<p>abcd</p>' });
    view.select(textOf(view, 'p'), 2);

    view.send({ type: 'format', format: 'bold' });
    expect(view.changes()).toEqual([]);

    view.enter('X');
    expect(view.changes().at(-1)).toBe('<p>ab<strong>X</strong>cd</p>');
  });

  it('then bold inside bold types the next text plain', () => {
    const view = openPage({ value: '<p><strong>abcd</strong></p>' });
    view.select(textOf(view, 'strong'), 2);

    view.send({ type: 'format', format: 'bold' });
    view.enter('X');

    expect(view.changes().at(-1)).toBe('<p><strong>ab</strong>X<strong>cd</strong></p>');
  });

  it('then the selection message names the formats around the caret', () => {
    const view = openPage({ value: '<blockquote><p><a href="https://a.b"><em>ab</em></a></p></blockquote>' });
    view.select(textOf(view, 'em'), 1);
    view.fire(view.window.document, new view.window.Event('selectionchange'));

    expect(view.sent.filter((message) => message.type === 'selection').at(-1)).toEqual({ type: 'selection', active: ['italic', 'link', 'quote'], collapsed: true });
  });
});

describe('Given paragraphs to turn into a list', () => {
  it('then ordered list lists them, unordered list switches it, and again unlists it', () => {
    const view = openPage({ value: '<p>a</p><p>b</p>' });
    view.select(textOf(view, 'p'), 0, textOf(view, 'p', 1), 1);

    view.send({ type: 'format', format: 'orderedList' });
    expect(view.changes().at(-1)).toBe('<ol><li>a</li><li>b</li></ol>');

    view.select(textOf(view, 'li'), 0);
    view.send({ type: 'format', format: 'unorderedList' });
    expect(view.changes().at(-1)).toBe('<ul><li>a</li><li>b</li></ul>');

    view.select(textOf(view, 'li'), 0);
    view.send({ type: 'format', format: 'unorderedList' });
    expect(view.changes().at(-1)).toBe('<p>a</p><p>b</p>');
  });

  it('then a list command on an empty field starts a list', () => {
    const view = openPage();
    view.send({ type: 'focus' });

    view.send({ type: 'format', format: 'unorderedList' });
    view.enter('a');

    expect(view.changes().at(-1)).toBe('<ul><li>a</li></ul>');
  });
});

describe('Given a paragraph to set off as a block', () => {
  it('then quote wraps it in a blockquote, and again unwraps it', () => {
    const view = openPage({ value: '<p>a</p>' });
    view.select(textOf(view, 'p'), 0);

    view.send({ type: 'format', format: 'quote' });
    expect(view.changes().at(-1)).toBe('<blockquote><p>a</p></blockquote>');

    view.select(textOf(view, 'p'), 0);
    view.send({ type: 'format', format: 'quote' });
    expect(view.changes().at(-1)).toBe('<p>a</p>');
  });

  it('then code block turns lines into one pre, and again back into paragraphs', () => {
    const view = openPage({ value: '<p>a</p><p>b</p>' });
    view.select(textOf(view, 'p'), 0, textOf(view, 'p', 1), 1);

    view.send({ type: 'format', format: 'codeBlock' });
    expect(view.changes().at(-1)).toBe('<pre>a<br>b</pre>');

    view.select(textOf(view, 'pre'), 0);
    view.send({ type: 'format', format: 'codeBlock' });
    expect(view.changes().at(-1)).toBe('<p>a<br>b</p>');
  });
});

describe('Given a link or an image to add', () => {
  it('then a link wraps the selection, with https added and opening apart', () => {
    const view = openPage({ value: '<p>abcd</p>' });
    view.select(textOf(view, 'p'), 0, textOf(view, 'p'), 2);

    view.send({ type: 'link', url: 'example.com' });

    expect(view.changes().at(-1)).toBe(
      '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">ab</a>cd</p>',
    );
  });

  it('then a link at the caret writes its address, and typing after it stays outside', () => {
    const view = openPage({ value: '<p>a</p>' });
    view.select(textOf(view, 'p'), 1);

    view.send({ type: 'link', url: 'https://x.y' });
    view.enter('!');

    expect(view.changes().at(-1)).toBe(
      '<p>a<a href="https://x.y" target="_blank" rel="noopener noreferrer">https://x.y</a>!</p>',
    );
  });

  it('then an image lands at the caret, held to the field width', () => {
    const view = openPage({ value: '<p>a</p>' });
    view.select(textOf(view, 'p'), 1);

    view.send({ type: 'image', url: 'https://x.y/i.png' });

    expect(view.changes().at(-1)).toBe('<p>a<img src="https://x.y/i.png" style="max-width: 100%; height: auto;"></p>');
  });
});

describe('Given a limit on the text length', () => {
  it('then an input that would pass it is refused, and the page says so', () => {
    const view = openPage({ value: '<p>abc</p>', maxLength: 4 });
    view.select(textOf(view, 'p'), 3);
    const event = new view.window.InputEvent('beforeinput', { inputType: 'insertText', data: 'xy', cancelable: true });

    view.fire(view.editor, event);

    expect(event.defaultPrevented).toBe(true);
    expect(view.sent.at(-1)).toEqual({ type: 'limit' });
  });

  it('then an input that fits, or one that replaces a selection, goes through', () => {
    const view = openPage({ value: '<p>abc</p>', maxLength: 4 });
    view.select(textOf(view, 'p'), 1, textOf(view, 'p'), 3);
    const event = new view.window.InputEvent('beforeinput', { inputType: 'insertText', data: 'xyz', cancelable: true });

    view.fire(view.editor, event);

    expect(event.defaultPrevented).toBe(false);
  });

  it('then text that landed past it anyway goes back to the last accepted text', () => {
    const view = openPage({ value: '<p>abc</p>', maxLength: 4 });
    view.select(textOf(view, 'p'), 3);

    view.enter('xy');

    expect(view.editor.innerHTML).toBe('<p>abc</p>');
    expect(view.changes()).toEqual([]);
    expect(view.sent.at(-1)).toEqual({ type: 'limit' });
  });

  it('then a limit of 0 means no limit, as on the web', () => {
    const view = openPage({ value: '<p>abc</p>', maxLength: 0 });
    view.select(textOf(view, 'p'), 3);
    const event = new view.window.InputEvent('beforeinput', { inputType: 'insertText', data: 'xy', cancelable: true });

    view.fire(view.editor, event);
    view.enter('xy');

    expect(event.defaultPrevented).toBe(false);
    expect(view.changes().at(-1)).toBe('<p>abcxy</p>');
  });

  it('then a link that would pass it is not added', () => {
    const view = openPage({ value: '<p>abc</p>', maxLength: 5 });
    view.select(textOf(view, 'p'), 3);

    view.send({ type: 'link', url: 'https://long.example' });

    expect(view.editor.innerHTML).toBe('<p>abc</p>');
    expect(view.sent.at(-1)).toEqual({ type: 'limit' });
  });

  it('then the change carries the text length, caret placeholders left out', () => {
    const view = openPage({ value: '<p>ab</p>', maxLength: 10 });
    view.select(textOf(view, 'p'), 2);

    view.enter('c');

    expect(view.sent.find((message) => message.type === 'change')).toEqual({ type: 'change', value: '<p>abc</p>', length: 3 });
  });

  it('then a new limit from the host applies, and none lifts it', () => {
    const view = openPage({ value: '<p>abc</p>' });
    view.send({ type: 'setLimit', maxLength: 3 });
    view.select(textOf(view, 'p'), 3);
    view.enter('d');
    expect(view.editor.textContent).toBe('abc');

    view.send({ type: 'setLimit' });
    view.select(textOf(view, 'p'), 3);
    view.enter('d');
    expect(view.changes().at(-1)).toBe('<p>abcd</p>');
  });
});

describe('Given the host sends a value', () => {
  it('then the page answers init and each setValue with the text length, never a change', () => {
    const view = openPage({ value: '<p>a\u200B<strong>bc</strong></p>' });
    expect(view.sent.filter((message) => message.type === 'length')).toEqual([{ type: 'length', length: 3 }]);

    view.send({ type: 'setValue', value: '<p>defg</p>' });

    expect(view.sent.filter((message) => message.type === 'length').at(-1)).toEqual({ type: 'length', length: 4 });
    expect(view.changes()).toEqual([]);
  });

  it('then a new value is drawn sanitised, with no change sent back', () => {
    const view = openPage({ value: '<p>a</p>' });

    view.send({ type: 'setValue', value: '<p><i>b</i><img src="x" onerror="y()"></p>' });

    expect(view.editor.innerHTML).toBe('<p><em>b</em><img src="x"></p>');
    expect(view.changes()).toEqual([]);
  });

  it('then the value the page just sent leaves the field as it is', () => {
    const view = openPage({ value: '<p>ab</p>' });
    view.select(textOf(view, 'p'), 2);
    view.enter('c');
    const textNode = textOf(view, 'p');

    view.send({ type: 'setValue', value: '<p>abc</p>' });

    expect(textOf(view, 'p')).toBe(textNode);
  });

  it('then a blank body sends an empty value', () => {
    const view = openPage({ value: '<p>a</p>' });
    const text = textOf(view, 'p');
    view.select(text, 0, text, 1);
    text.deleteData(0, 1);

    view.fire(view.editor, new view.window.InputEvent('input', { inputType: 'deleteContentBackward' }));

    expect(view.changes().at(-1)).toBe('');
    expect(view.editor.getAttribute('data-empty')).toBe('true');
  });
});

describe('Given a paste', () => {
  const paste = (view: Page, data: Record<string, string>) => {
    const event = new view.window.Event('paste', { cancelable: true, bubbles: true });
    Object.assign(event, { clipboardData: { getData: (kind: string) => data[kind] ?? '' } });
    view.fire(view.editor, event);
    return event;
  };

  it('then pasted HTML goes in sanitised', () => {
    const view = openPage({ value: '<p>a</p>' });
    view.select(textOf(view, 'p'), 1);

    const event = paste(view, { 'text/html': '<span style="font-weight:700">B</span><script>x()</script>' });

    expect(event.defaultPrevented).toBe(true);
    expect(view.changes().at(-1)).toBe('<p>a<strong>B</strong></p>');
  });

  it('then pasted plain text keeps its lines as line breaks', () => {
    const view = openPage({ value: '<p>a</p>' });
    view.select(textOf(view, 'p'), 1);

    paste(view, { 'text/plain': 'b\nc' });

    expect(view.changes().at(-1)).toBe('<p>ab<br>c</p>');
  });
});

describe('Given a paste on a field that is read-only or disabled', () => {
  it.each([
    [true, false],
    [false, true],
  ])('then (readOnly %s, disabled %s) the paste changes nothing and sends no change', (readOnly, disabled) => {
    const subject = openPage({ value: '<p>a</p>', readOnly, disabled });
    subject.select(textOf(subject, 'p'), 1);
    const event = new subject.window.Event('paste', { cancelable: true, bubbles: true });
    Object.assign(event, { clipboardData: { getData: (kind: string) => (kind === 'text/plain' ? 'ZZ' : '') } });

    subject.fire(subject.editor, event);

    expect(event.defaultPrevented).toBe(true);
    expect(subject.editor.innerHTML).toBe('<p>a</p>');
    expect(subject.changes()).toEqual([]);
  });
});

describe('Given the field is read-only or disabled', () => {
  it.each([
    [true, false],
    [false, true],
  ])('then (readOnly %s, disabled %s) nothing edits it', (readOnly, disabled) => {
    const subject = openPage({ value: '<p>ab</p>' });
    subject.send({ type: 'setEditable', readOnly, disabled });
    subject.select(textOf(subject, 'p'), 0, textOf(subject, 'p'), 2);

    subject.send({ type: 'format', format: 'bold' });

    expect(subject.editor.getAttribute('contenteditable')).toBe('false');
    expect(subject.editor.innerHTML).toBe('<p>ab</p>');
    expect(subject.editor.getAttribute('aria-disabled')).toBe(String(disabled));
  });
});

describe('Given focus moves', () => {
  it('then the host can focus and blur the field, and the page says so', () => {
    const view = openPage({ value: '<p>a</p>' });

    view.send({ type: 'focus' });
    expect(view.sent).toContainEqual({ type: 'focus' });

    view.send({ type: 'blur' });
    expect(view.sent.at(-1)).toEqual({ type: 'blur' });
  });
});

describe('Given a message the page does not know', () => {
  it('then it is ignored', () => {
    const view = openPage({ value: '<p>a</p>' });
    const api = (view.window as unknown as { __richTextEditor: { receive: (json: string) => void } }).__richTextEditor;

    api.receive('not json');
    api.receive(JSON.stringify({ type: 'explode' }));
    api.receive(JSON.stringify({ type: 'format', format: 'blink' }));

    expect(view.editor.innerHTML).toBe('<p>a</p>');
  });
});

describe('Given a malformed host message', () => {
  const MALFORMED: [string, unknown][] = [
    ['a prototype key as the type', { type: 'hasOwnProperty' }],
    ['__proto__ as the type', { type: '__proto__' }],
    ['toString as the type', { type: 'toString' }],
    ['a prototype key as the format', { type: 'format', format: 'constructor' }],
    ['an init with no payload', { type: 'init' }],
    ['an init with no theme', { type: 'init', init: { value: '<p>b</p>', placeholder: '', readOnly: false, disabled: false, minHeightPx: 1 } }],
    ['an init with a theme of the wrong types', { type: 'init', init: { value: '<p>b</p>', placeholder: '', readOnly: false, disabled: false, minHeightPx: 1, theme: { ...THEME, fontSizePx: '16' } } }],
    ['a setValue with a number', { type: 'setValue', value: 7 }],
    ['a setEditable with strings', { type: 'setEditable', readOnly: 'true', disabled: 'false' }],
    ['a setTheme with no theme', { type: 'setTheme' }],
    ['a setLimit with a string', { type: 'setLimit', maxLength: '3' }],
    ['a link with a number', { type: 'link', url: 5 }],
    ['an image with an object', { type: 'image', url: { src: 'x' } }],
    ['an array', ['init']],
    ['null', null],
  ];

  it.each(MALFORMED)('then %s is ignored without a throw', (_name, message) => {
    const subject = openPage({ value: '<p>a</p>', maxLength: 10 });
    const api = (subject.window as unknown as { __richTextEditor: { receive: (json: string) => void } }).__richTextEditor;
    const before = subject.sent.length;

    expect(() => api.receive(JSON.stringify(message))).not.toThrow();
    expect(subject.editor.innerHTML).toBe('<p>a</p>');
    expect(subject.editor.getAttribute('contenteditable')).toBe('true');
    expect(subject.window.document.documentElement.style.getPropertyValue('--rte-font-size')).toBe('16px');
    expect(subject.sent.slice(before)).toEqual([]);
  });
});
