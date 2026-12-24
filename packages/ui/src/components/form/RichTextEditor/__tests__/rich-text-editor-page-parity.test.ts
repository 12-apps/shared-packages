/**
 * The native editing page carries its own sanitiser (it cannot import
 * DOMPurify or a web file). This runs one fixture list through both and
 * expects the same HTML, so a rule changed on one side alone fails here.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { wrapSelectionWithLink } from '../RichTextEditor.dom';
import { hostScript } from '../RichTextEditor.bridge.native';
import type { PageMessage } from '../RichTextEditor.bridge.native';
import { richTextEditorPage } from '../RichTextEditor.page.native';
import { sanitize } from '../RichTextEditor.sanitize';
import { valueOfContent } from '../RichTextEditor.value';

import { CLOBBER_FIXTURES, CLOBBER_NAMES, PARITY_FIXTURES } from './rich-text-editor-parity-fixtures';

interface PageApi {
  sanitize: (html: string) => string;
  valueOf: (html: string) => string;
}

const THEME = {
  text: 'rgb(1, 2, 3)',
  placeholder: 'rgb(1, 2, 3)',
  disabledText: 'rgb(1, 2, 3)',
  accent: 'rgb(1, 2, 3)',
  quoteEdge: 'rgb(1, 2, 3)',
  quoteBackground: 'rgb(1, 2, 3)',
  codeBackground: 'rgb(1, 2, 3)',
  fontFamily: 'Inter',
  fontSizePx: 16,
  lineHeight: 1.5,
  spacingPx: 8,
};

let frame: HTMLIFrameElement;
let api: PageApi;

beforeAll(() => {
  frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const page = frame.contentWindow as Window & { __richTextEditor: PageApi };
  page.document.open();
  page.document.write(richTextEditorPage());
  page.document.close();
  api = page.__richTextEditor;
});

afterAll(() => {
  frame.remove();
});

describe('Given the web sanitiser and the native page sanitiser', () => {
  it.each(PARITY_FIXTURES)('then %s markup sanitises the same: %s', (_source, html) => {
    expect(api.sanitize(html)).toBe(sanitize(html));
  });

  it.each(PARITY_FIXTURES)('then %s markup gives the same value: %s', (_source, html) => {
    expect(api.valueOf(html)).toBe(valueOfContent(html));
  });
});

type Boundaries = (root: HTMLElement) => [Node, number, Node, number];

const textIn = (root: HTMLElement, selector: string, index = 0): Node =>
  (root.querySelectorAll(selector)[index] as Element).lastChild as Node;

const LINK_CASES: [string, string, Boundaries][] = [
  ['plain text', '<p>abcd</p>', (root) => [textIn(root, 'p'), 0, textIn(root, 'p'), 2]],
  ['bold and plain text', '<p><strong>ab</strong>cd</p>', (root) => [textIn(root, 'strong'), 0, textIn(root, 'p'), 2]],
  ['two paragraphs', '<p>ab</p><p>cd</p>', (root) => [textIn(root, 'p'), 1, textIn(root, 'p', 1), 1]],
  ['text inside a link', '<p><a href="https://a.b">abcd</a></p>', (root) => [textIn(root, 'a'), 1, textIn(root, 'a'), 3]],
  ['the caret inside a link', '<p><a href="https://a.b">ab</a></p>', (root) => [textIn(root, 'a'), 1, textIn(root, 'a'), 1]],
  ['the caret', '<p>ab</p>', (root) => [textIn(root, 'p'), 2, textIn(root, 'p'), 2]],
];

const rangeIn = (owner: Document, root: HTMLElement, boundaries: Boundaries): Range => {
  const [start, startOffset, end, endOffset] = boundaries(root);
  const range = owner.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = owner.getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  return range;
};

const webLinkValue = (html: string, boundaries: Boundaries, url: string): string => {
  const editor = document.createElement('div');
  editor.setAttribute('contenteditable', 'true');
  editor.innerHTML = html;
  document.body.appendChild(editor);
  wrapSelectionWithLink(rangeIn(document, editor, boundaries), url);
  const value = valueOfContent(editor.innerHTML);
  editor.remove();
  return value;
};

const pageLinkValue = (html: string, boundaries: Boundaries, url: string): string | undefined => {
  const sent: PageMessage[] = [];
  const linkFrame = document.createElement('iframe');
  document.body.appendChild(linkFrame);
  const win = linkFrame.contentWindow as Window & typeof globalThis;
  Object.assign(win, { ReactNativeWebView: { postMessage: (raw: string) => sent.push(JSON.parse(raw) as PageMessage) } });
  win.document.open();
  win.document.write(richTextEditorPage());
  win.document.close();
  win.eval(hostScript({ type: 'init', init: { value: html, placeholder: '', readOnly: false, disabled: false, minHeightPx: 100, theme: THEME } }));
  rangeIn(win.document, win.document.getElementById('editor') as HTMLElement, boundaries);
  win.eval(hostScript({ type: 'link', url }));
  linkFrame.remove();
  const changes = sent.flatMap((message) => (message.type === 'change' ? [message.value] : []));
  return changes.at(-1);
};

describe('Given a link added on the web editor and on the native page', () => {
  it.each(LINK_CASES)('then a link over %s stores the same value', (_name, html, boundaries) => {
    const web = webLinkValue(html, boundaries, 'x.y');

    expect(pageLinkValue(html, boundaries, 'x.y')).toBe(web);
  });
});

type Realm = Window & typeof globalThis;

// The browser's form named getter ([LegacyOverrideBuiltIns]): a control named
// like a DOM property shadows it. Laid over one realm's HTMLFormElement.
const clobberForms = (realm: Realm): (() => void) => {
  const proto = realm.HTMLFormElement.prototype;
  CLOBBER_NAMES.forEach((name) => {
    let owner: object | null = Object.getPrototypeOf(proto);
    while (owner && !Object.getOwnPropertyDescriptor(owner, name)) owner = Object.getPrototypeOf(owner);
    const native = owner ? Object.getOwnPropertyDescriptor(owner, name) : undefined;
    Object.defineProperty(proto, name, {
      configurable: true,
      get(this: HTMLFormElement) {
        const named = realm.Element.prototype.querySelector.call(this, `[name="${name}"]`);
        if (named) return named;
        return native?.get ? native.get.call(this) : native?.value;
      },
    });
  });
  return () => CLOBBER_NAMES.forEach((name) => Reflect.deleteProperty(proto, name));
};

describe('Given a form whose controls shadow its DOM properties', () => {
  const restores: (() => void)[] = [];

  beforeAll(() => {
    restores.push(clobberForms(window as Realm), clobberForms(frame.contentWindow as Realm));
  });

  afterAll(() => {
    restores.splice(0).forEach((restore) => restore());
  });

  it.each(CLOBBER_FIXTURES)('then the page cleans it as the web does: %s', (html, web) => {
    expect(sanitize(html)).toBe(web);
    expect(api.sanitize(html)).toBe(sanitize(html));
  });
});
