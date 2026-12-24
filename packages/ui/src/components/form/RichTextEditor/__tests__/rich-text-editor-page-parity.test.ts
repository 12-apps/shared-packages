/**
 * The native editing page carries its own sanitiser (it cannot import
 * DOMPurify or a web file). This runs one fixture list through both and
 * expects the same HTML, so a rule changed on one side alone fails here.
 */
import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { richTextEditorPage } from '../RichTextEditor.page.native';
import { sanitize } from '../RichTextEditor.sanitize';
import { valueOfContent } from '../RichTextEditor.value';

import { PARITY_FIXTURES } from './rich-text-editor-parity-fixtures';

interface PageApi {
  sanitize: (html: string) => string;
  valueOf: (html: string) => string;
}

let page: JSDOM;
let api: PageApi;

beforeAll(() => {
  page = new JSDOM(richTextEditorPage(), { runScripts: 'dangerously' });
  api = (page.window as unknown as { __richTextEditor: PageApi }).__richTextEditor;
});

afterAll(() => {
  page.window.close();
});

describe('Given the web sanitiser and the native page sanitiser', () => {
  it.each(PARITY_FIXTURES)('then %s markup sanitises the same: %s', (_source, html) => {
    expect(api.sanitize(html)).toBe(sanitize(html));
  });

  it.each(PARITY_FIXTURES)('then %s markup gives the same value: %s', (_source, html) => {
    expect(api.valueOf(html)).toBe(valueOfContent(html));
  });
});
