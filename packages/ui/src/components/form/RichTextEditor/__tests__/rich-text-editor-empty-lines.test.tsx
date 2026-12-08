/**
 * FUT-6427: Enter in an empty editor makes empty lines (`<div><br></div>`,
 * `<p><br></p>`, `<br>`). They still count as empty, so the change handler
 * emits '', but each line must take a line of its own, as on a plain editor:
 * only the first shares the hint's grid cell, and from two lines on the hint
 * goes and the box stacks the lines in the block flow.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RichTextEditor } from '../RichTextEditor';

const SEVERAL_EMPTY_LINES: Array<[string, string]> = [
  ['two <div><br></div>', '<div><br></div><div><br></div>'],
  ['three <p><br></p>', '<p><br></p><p><br></p><p><br></p>'],
  ['two empty <p></p>', '<p></p><p></p>'],
  ['two bare <br>', '<br><br>'],
];

// jsdom has no layout, so the placement is read from the stylesheet the editor
// injected, with the whitespace taken out of the selectors.
const emptyRules = (): string[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText.replace(/\s+/g, ' ')))
    .filter((text) => text.includes('[data-empty="true"]'));

const ruleFor = (selectorEnd: string): string =>
  emptyRules().find((text) => (text.split('{')[0] ?? '').replace(/\s+/g, '').endsWith(selectorEnd)) ?? '';

describe('Given several empty lines in the editor', () => {
  it.each(SEVERAL_EMPTY_LINES)('%s still count as empty: the handler emits an empty string', (_name, html) => {
    const onChange = vi.fn();
    const { getByTestId } = render(<RichTextEditor value="hello" onChange={onChange} />);
    const editor = getByTestId('editor-content');

    editor.innerHTML = html;
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('');
    expect(editor.getAttribute('data-empty')).toBe('true');
  });

  it('puts every line after the first in a row of its own, never in the hint cell', () => {
    render(<RichTextEditor value="" />);

    const later = ruleFor('[data-empty="true"]>*+*');
    expect(later).toContain('grid-row: auto');
    // Grid items do not collapse margins: the top one goes, or a paragraph gap doubles.
    expect(later).toContain('margin-top: 0');
  });

  it('drops the hint and the grid from two lines on, so they stack as with text', () => {
    render(<RichTextEditor value="" />);

    expect(ruleFor('[data-empty="true"]:has(>*+*)')).toContain('display: block');
    expect(ruleFor('[data-empty="true"]:has(>*+*)::before')).toContain('content: none');
  });

  it('keeps a single empty line in the hint cell', () => {
    render(<RichTextEditor value="" />);

    expect(ruleFor('[data-empty="true"]>*')).toContain('grid-area: 1/2');
    expect(ruleFor('[data-empty="true"]::before')).toContain('grid-area: 1/2');
  });
});
