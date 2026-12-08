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

const firstText = (node: Node): Text => {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  return walker.nextNode() as Text;
};

// Selects from `from` characters into the first block's text to `to` characters
// into the last block's text.
const selectAcross = (editor: HTMLElement, blocks: [string, string], from: number, to: number) => {
  const start = firstText(editor.querySelector(blocks[0]) as Element);
  const end = firstText(editor.querySelector(blocks[1]) as Element);
  const range = document.createRange();
  range.setStart(start, from);
  range.setEnd(end, to);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
  return range;
};

afterEach(() => {
  mounted.splice(0).forEach((element) => element.remove());
  window.getSelection()?.removeAllRanges();
});

const BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'div'];
const FORMATS = ['strong', 'em', 'u', 's'];

describe('Given a selection across two blocks of the same kind', () => {
  it.each(BLOCKS)('then <%s> keeps both blocks and wraps each one\'s own part', (tag) => {
    const editor = editorWith(`<${tag}>ab</${tag}><${tag}>cd</${tag}>`);
    const range = selectAcross(editor, [`${tag}:nth-of-type(1)`, `${tag}:nth-of-type(2)`], 1, 1);

    wrapSelection(range, 'strong', editor);

    expect(editor.innerHTML).toBe(
      `<${tag}>a<strong>b</strong></${tag}><${tag}><strong>c</strong>d</${tag}>`,
    );
  });

  it('then two <li> items each keep their own element', () => {
    const editor = editorWith('<ul><li>ab</li><li>cd</li></ul>');
    const range = selectAcross(editor, ['li:nth-of-type(1)', 'li:nth-of-type(2)'], 1, 1);

    wrapSelection(range, 'strong', editor);

    expect(editor.innerHTML).toBe('<ul><li>a<strong>b</strong></li><li><strong>c</strong>d</li></ul>');
  });

  it.each(FORMATS)('then <%s> is applied the same way', (tag) => {
    const editor = editorWith('<p>ab</p><p>cd</p>');
    const range = selectAcross(editor, ['p:nth-of-type(1)', 'p:nth-of-type(2)'], 1, 1);

    wrapSelection(range, tag, editor);

    expect(editor.innerHTML).toBe(`<p>a<${tag}>b</${tag}></p><p><${tag}>c</${tag}>d</p>`);
  });
});

describe('Given a selection across a mix of blocks', () => {
  it('then each block keeps its own kind, and a middle block is wrapped whole', () => {
    const editor = editorWith('<h2>ab</h2><ul><li>cd</li></ul><blockquote>ef</blockquote><pre>gh</pre>');
    const range = selectAcross(editor, ['h2', 'pre'], 1, 1);

    wrapSelection(range, 'em', editor);

    expect(editor.innerHTML).toBe(
      '<h2>a<em>b</em></h2><ul><li><em>cd</em></li></ul><blockquote><em>ef</em></blockquote><pre><em>g</em>h</pre>',
    );
  });

  it('then a loose first line and a <div> line (Chromium Enter) are both blocks', () => {
    const editor = editorWith('ab<div>cd</div>');
    const range = document.createRange();
    range.setStart(editor.firstChild as Text, 1);
    range.setEnd(editor.querySelector('div')?.firstChild as Text, 1);

    wrapSelection(range, 'strong', editor);

    expect(editor.innerHTML).toBe('a<strong>b</strong><div><strong>c</strong>d</div>');
  });

  it('then an inner format is kept and a part already in the format is not nested', () => {
    const editor = editorWith('<p>a<em>bc</em></p><p><strong>d</strong>ef</p>');
    const range = selectAcross(editor, ['p:nth-of-type(1)', 'p:nth-of-type(2)'], 0, 1);

    wrapSelection(range, 'strong', editor);

    expect(editor.querySelectorAll('strong strong')).toHaveLength(0);
    expect(editor.querySelectorAll('p')).toHaveLength(2);
    expect(editor.querySelector('p:nth-of-type(1) em')?.textContent).toBe('bc');
  });
});

describe('Given a format applied across blocks', () => {
  it('then the selection still covers the same text', () => {
    const editor = editorWith('<p>ab</p><p>cd</p>');
    const range = selectAcross(editor, ['p:nth-of-type(1)', 'p:nth-of-type(2)'], 1, 1);
    const before = range.toString();

    wrapSelection(range, 'strong', editor);

    expect(before).toBe('bc');
    expect(window.getSelection()?.toString()).toBe('bc');
  });

  it('then pressing the same format again switches it off in every block', () => {
    const editor = editorWith('<p>ab</p><p>cd</p>');
    wrapSelection(selectAcross(editor, ['p:nth-of-type(1)', 'p:nth-of-type(2)'], 1, 1), 'strong', editor);

    wrapSelection(window.getSelection()?.getRangeAt(0) as Range, 'strong', editor);

    expect(editor.innerHTML).toBe('<p>ab</p><p>cd</p>');
  });

  it('then no inline element holds a block', () => {
    const editor = editorWith('<ul><li>ab</li></ul><p>cd</p>');
    wrapSelection(selectAcross(editor, ['li', 'p'], 0, 2), 'u', editor);

    expect(editor.querySelectorAll('u p, u li, u ul')).toHaveLength(0);
    expect(editor.querySelectorAll('u')).toHaveLength(2);
  });
});
