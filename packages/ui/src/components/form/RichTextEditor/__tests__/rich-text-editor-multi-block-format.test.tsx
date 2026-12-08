/**
 * FUT-6427: an inline format on a selection that spans several blocks wraps each
 * block's own part inside that block, and the selection survives.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { wrapSelection } from '../RichTextEditor.dom';

const mounted: HTMLElement[] = [];

const editorWith = (html: string) => {
  const editor = document.createElement('div');
  editor.contentEditable = 'true';
  editor.innerHTML = html;
  document.body.appendChild(editor);
  mounted.push(editor);
  return editor;
};

const textNodesOf = (node: Node): Text[] => {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  return texts;
};

// Selects from `from` characters into the editor's first text to `to` characters
// into its last text, and returns the range.
const selectAcross = (editor: HTMLElement, from: number, to: number) => {
  const texts = textNodesOf(editor);
  const range = document.createRange();
  range.setStart(texts[0] as Text, from);
  range.setEnd(texts.at(-1) as Text, to);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  return range;
};

// Formats the selection and returns the editor.
const format = (html: string, tag: string, from = 1, to = 1) => {
  const editor = editorWith(html);
  wrapSelection(selectAcross(editor, from, to), tag, editor);
  return editor;
};

afterEach(() => {
  mounted.splice(0).forEach((element) => element.remove());
  window.getSelection()?.removeAllRanges();
});

const BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'div'];
const FORMATS = ['strong', 'em', 'u', 's'];

describe('Given a selection across two blocks of the same kind', () => {
  it.each(BLOCKS)('then <%s> keeps both blocks and wraps each one\'s own part', (tag) => {
    const { innerHTML } = format(`<${tag}>ab</${tag}><${tag}>cd</${tag}>`, 'strong');

    const first = `<${tag}>a<strong>b</strong></${tag}>`;
    const second = `<${tag}><strong>c</strong>d</${tag}>`;
    expect(innerHTML).toBe(first + second);
  });

  it('then two <li> items each keep their own element', () => {
    const { innerHTML } = format('<ul><li>ab</li><li>cd</li></ul>', 'strong');

    expect(innerHTML).toBe('<ul><li>a<strong>b</strong></li><li><strong>c</strong>d</li></ul>');
  });

  it.each(FORMATS)('then <%s> is applied the same way', (tag) => {
    const { innerHTML } = format('<p>ab</p><p>cd</p>', tag);

    expect(innerHTML).toBe(`<p>a<${tag}>b</${tag}></p><p><${tag}>c</${tag}>d</p>`);
  });
});

describe('Given a selection across a mix of blocks', () => {
  it('then each block keeps its own kind, and a middle block is wrapped whole', () => {
    const { innerHTML } = format('<h2>ab</h2><ul><li>cd</li></ul><blockquote>ef</blockquote><pre>gh</pre>', 'em');

    expect(innerHTML).toContain('<h2>a<em>b</em></h2><ul><li><em>cd</em></li></ul>');
    expect(innerHTML).toContain('<blockquote><em>ef</em></blockquote><pre><em>g</em>h</pre>');
  });

  it('then a loose first line and a <div> line (Chromium Enter) are both blocks', () => {
    const { innerHTML } = format('ab<div>cd</div>', 'strong');

    expect(innerHTML).toBe('a<strong>b</strong><div><strong>c</strong>d</div>');
  });

  it('then an inner format is kept and a part already in the format is not nested', () => {
    const result = format('<p>a<em>bc</em></p><p><strong>d</strong>ef</p>', 'strong', 0, 1);

    expect(result.querySelectorAll('strong strong')).toHaveLength(0);
    expect(result.querySelectorAll('p')).toHaveLength(2);
    expect(result.querySelector('em')?.textContent).toBe('bc');
  });
});

describe('Given a format applied across blocks', () => {
  it('then the selection still covers the same text', () => {
    format('<p>ab</p><p>cd</p>', 'strong');

    expect(window.getSelection()?.toString()).toBe('bc');
  });

  it('then pressing the same format again switches it off in every block', () => {
    const editor = format('<p>ab</p><p>cd</p>', 'strong');

    wrapSelection(window.getSelection()?.getRangeAt(0) as Range, 'strong', editor);

    expect(editor.innerHTML).toBe('<p>ab</p><p>cd</p>');
  });

  it('then no inline element holds a block', () => {
    const result = format('<ul><li>ab</li></ul><p>cd</p>', 'u', 0, 2);

    expect(result.querySelectorAll('u p, u li, u ul')).toHaveLength(0);
    expect(result.querySelectorAll('u')).toHaveLength(2);
  });
});

describe('Given whitespace between the blocks, as pretty-printed html has', () => {
  it('then the whitespace gets no element of its own', () => {
    const { innerHTML } = format('<p>ab</p>\n<p>cd</p>', 'strong');

    expect(innerHTML).toBe('<p>a<strong>b</strong></p>\n<p><strong>c</strong>d</p>');
  });

  it('then a list keeps only its items as the wrapped parts', () => {
    const { innerHTML } = format('<ul><li>ab</li>\n<li>cd</li></ul>', 'strong');

    expect(innerHTML).toBe('<ul><li>a<strong>b</strong></li>\n<li><strong>c</strong>d</li></ul>');
  });

  it('then a selection of nothing but a space is still formatted', () => {
    const editor = editorWith('<p>a b</p>');
    const text = textNodesOf(editor)[0] as Text;
    const range = document.createRange();
    range.setStart(text, 1);
    range.setEnd(text, 2);
    wrapSelection(range, 'strong', editor);

    expect(editor.innerHTML).toBe('<p>a<strong> </strong>b</p>');
  });
});
