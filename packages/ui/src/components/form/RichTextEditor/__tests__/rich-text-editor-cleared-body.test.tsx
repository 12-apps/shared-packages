/**
 * FUT-6427: clearing all the text leaves the browser's `<br>` (or an empty
 * block) behind; the editor reports it as empty and shows its hint again.
 */
import { fireEvent, render } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getOverlayAlpha } from '@mui/material/styles/index.js';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { RichTextEditor } from '../RichTextEditor';

const ZERO_WIDTH_SPACE = '​';

const SHAPES: Array<[string, string]> = [
  ['a bare <br>', '<br>'],
  ['<p><br></p>', '<p><br></p>'],
  ['an empty <p></p>', '<p></p>'],
  ['<div><br></div>', '<div><br></div>'],
  ['<br> with a caret placeholder', `<br>${ZERO_WIDTH_SPACE}`],
  ['<p><br></p> with a caret placeholder', `<p>${ZERO_WIDTH_SPACE}<br></p>`],
  ['<p></p> holding only a placeholder', `<p>${ZERO_WIDTH_SPACE}</p>`],
  ['<div><br></div> with a caret placeholder', `<div>${ZERO_WIDTH_SPACE}<br></div>`],
];

const setup = (value = 'hello') => {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} />);
  const editor = view.getByTestId('editor-content');
  return { editor, onChange };
};

describe('Given all the text deleted, leaving', () => {
  it.each(SHAPES)('%s, the change handler emits an empty string and the hint shows', (_name, shape) => {
    const { editor, onChange } = setup();
    expect(editor.getAttribute('data-empty')).toBe('false');

    editor.innerHTML = shape;
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('');
    expect(editor.getAttribute('data-empty')).toBe('true');
  });

  it.each(SHAPES)('%s, the DOM is left as the browser made it', (_name, shape) => {
    const { editor } = setup();

    editor.innerHTML = shape;
    fireEvent.input(editor);

    expect(editor.innerHTML).toBe(shape);
  });
});

describe('Given content that is not empty', () => {
  it.each(['<p>x</p>', '<p><br>x</p>', '<p><img src="a.png"></p>'])(
    'then %s is emitted as it is and the hint stays off',
    (html) => {
      const { editor, onChange } = setup('');

      editor.innerHTML = html;
      fireEvent.input(editor);

      expect(onChange).toHaveBeenLastCalledWith(html);
      expect(editor.getAttribute('data-empty')).toBe('false');
    },
  );
});

// FUT-6539 moved `<ul><li><br></li></ul>` here from the block above: it holds
// no text, so the host receives an empty value, while the hint keeps FUT-6427's
// shapes and stays off, since it would be drawn over the bullet.
describe('Given emptied blocks that are not the hint\'s shapes', () => {
  it.each([
    '<ul><li><br></li></ul>',
    `<ol><li>${ZERO_WIDTH_SPACE}</li></ol>`,
    '<h2><br></h2>',
    '<blockquote><br></blockquote>',
    '<pre><br></pre>',
    '<p> </p>',
  ])('then %s emits an empty string, the hint stays off and the DOM is left as it is', (html) => {
    const { editor, onChange } = setup();

    editor.innerHTML = html;
    fireEvent.input(editor);

    expect(onChange).toHaveBeenLastCalledWith('');
    expect(editor.getAttribute('data-empty')).toBe('false');
    expect(editor.innerHTML).toBe(html);
  });
});

// jsdom has no layout, so the hint's placement is read from the stylesheet the
// editor injected: the hint must be out of the flow, or an empty block under it
// (`<p><br></p>`) is pushed down a line when the hint comes back.
describe('Given the empty hint', () => {
  const hintRule = (): string => {
    const rules = Array.from(document.styleSheets).flatMap((sheet) =>
      Array.from(sheet.cssRules).map((rule) => rule.cssText),
    );
    return rules.find((text) => text.includes('data-empty="true"') && text.includes('::before')) ?? '';
  };

  it('shares one grid cell with the empty block, and never takes a click', () => {
    render(<RichTextEditor value="" />);

    const rule = hintRule();
    expect(rule).toContain('grid-area: 1/2');
    expect(rule).toContain('pointer-events: none');
    expect(rule).not.toContain('position: absolute');
  });

  it('makes the content box a grid while it is empty, so the taller of the two sets the row', () => {
    const { getByTestId } = render(<RichTextEditor value="" />);

    expect(getComputedStyle(getByTestId('editor-content')).display).toBe('grid');
  });

  // FUT-6541: the hint is text a person reads, so it clears 4.5:1 on the
  // editor's own paper (`<Paper elevation={1}>`: in dark mode MUI lays a white
  // overlay over it). It was `text.disabled`, 2.68:1 on white.
  it.each(['light', 'dark'] as const)('is legible in %s mode: at least 4.5:1 on the paper', (mode) => {
    const theme = createTheme({ palette: { mode } });
    const { getByTestId } = render(
      <ThemeProvider theme={theme}>
        <RichTextEditor value="" />
      </ThemeProvider>,
    );
    const classes = Array.from(getByTestId('editor-content').classList);
    const rule = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules).map((r) => r.cssText))
      .find((text) => text.includes('::before') && classes.some((c) => text.includes(`.${c}[data-empty="true"]`)));

    const ink = decomposeColor(/(?:^|[;{\s])color:\s*([^;}]+)/.exec(rule ?? '')?.[1]?.trim() ?? '');
    const paper =
      mode === 'dark'
        ? blend(theme.palette.background.paper, '#ffffff', Number(getOverlayAlpha(1)))
        : theme.palette.background.paper;
    const [r = 0, g = 0, b = 0, a = 1] = ink.values;
    const painted = blend(paper, `rgb(${r}, ${g}, ${b})`, a);

    expect(getContrastRatio(painted, paper)).toBeGreaterThanOrEqual(4.5);
  });
});
