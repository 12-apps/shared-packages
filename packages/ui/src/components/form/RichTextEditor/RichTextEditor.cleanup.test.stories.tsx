/**
 * What the browser leaves in the editor that the editor must clean up
 * (FUT-6539), run in a real Chromium by `test-storybook`:
 *
 * - a selection across two blocks, typed over, may make Chromium wrap the
 *   moved text in a `<span style="…">`; a paste of styled html does the same;
 * - a list item emptied by deleting its text is an empty value, not html.
 *
 * Each story prints the value the editor emitted under it, so a screenshot
 * shows what the host receives.
 */
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../test-utils/must';

import { RichTextEditor } from './RichTextEditor';
import type { RichTextEditorProps } from './RichTextEditor.types';

const meta: Meta<typeof RichTextEditor> = {
  title: 'Form/RichTextEditor/Tests/Cleanup',
  component: RichTextEditor,
  parameters: { layout: 'padded' },
  tags: ['test', 'component:RichTextEditor'],
};

export default meta;
export type Story = StoryObj<typeof meta>;

// The editor and, under it, the last value it emitted.
const EmittedProbe = ({ value: initial = '', ...props }: Partial<RichTextEditorProps>) => {
  const [value, setValue] = useState(initial);
  return (
    <Box sx={{ width: '100%', maxWidth: 600 }}>
      <RichTextEditor {...props} value={initial} onChange={setValue} height={160} />
      <Box component="pre" data-testid="emitted" sx={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
        {JSON.stringify(value)}
      </Box>
    </Box>
  );
};

// Selects from `startOffset` in one text node to `endOffset` in another.
const selectAcross = (start: Node, startOffset: number, end: Node, endOffset: number) => {
  const range = document.createRange();
  range.setStart(start, startOffset);
  range.setEnd(end, endOffset);
  const selection = must(window.getSelection(), 'selection');
  selection.removeAllRanges();
  selection.addRange(range);
};

const firstText = (element: Element | null | undefined): Node => must(element?.firstChild, 'text node');

export const SpanFromABlockMerge: Story = {
  render: () => <EmittedProbe value="<p>first line</p><p>second line</p>" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    await waitFor(() => expect(editor.querySelectorAll('p')).toHaveLength(2));
    await userEvent.click(editor);

    // The real merge: a selection from inside the first paragraph to inside
    // the second, typed over. `execCommand` runs Chromium's own editing.
    const [first, second] = Array.from(editor.querySelectorAll('p'));
    selectAcross(firstText(first), 5, firstText(second), 6);
    document.execCommand('insertText', false, 'x');
    // Chromium keeps the space before `line` as a no-break space.
    await waitFor(() => expect(editor.textContent?.replace(/\s/g, ' ')).toBe('firstx line'));
    await expect(editor.innerHTML).not.toContain('<span');

    // Styled html pasted in goes through the same `input` path.
    document.execCommand('insertHTML', false, '<span style="color: red">y</span>');
    await waitFor(() => expect(editor.textContent).toContain('y'));
    await expect(editor.innerHTML).not.toMatch(/<span|style=/);
    await expect(canvas.getByTestId('emitted').textContent).not.toContain('span');

    // The caret stays where the person typed: the next letter follows the `y`.
    document.execCommand('insertText', false, 'z');
    await waitFor(() => expect(editor.textContent).toContain('yz'));
  },
};

export const ClearedListEmitsEmpty: Story = {
  render: () => <EmittedProbe />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('editor-content'));
    await userEvent.click(canvas.getByTestId('toolbar-unorderedList'));
    const editor = canvas.getByTestId('editor-content');
    document.execCommand('insertText', false, 'word');
    await waitFor(() => expect(canvas.getByTestId('emitted').textContent).toContain('word'));

    const item = must(editor.querySelector('li'), 'list item');
    const range = document.createRange();
    range.selectNodeContents(item);
    const selection = must(window.getSelection(), 'selection');
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand('delete');

    // The empty bullet stays where the caret is, the value is empty, and the
    // hint stays off so it is not drawn over the bullet.
    await waitFor(() => expect(canvas.getByTestId('emitted').textContent).toBe('""'));
    await expect(editor.innerHTML).toContain('<li>');
    await expect(editor.getAttribute('data-empty')).toBe('false');
  },
};

// The empty editor's hint (FUT-6541): read as a hint, and legible.
export const EmptyHint: Story = {
  render: () => <EmittedProbe placeholder="Escreva o texto da novidade" />,
};

// A host that offers no underline (the toolbar has no button for it) cannot
// receive one from the keyboard either: Ctrl/Cmd+U does nothing here.
export const UnderlineOff: Story = {
  render: () => <EmittedProbe value="<p>sublinhado</p>" toolbar={{ underline: false }} />,
};
