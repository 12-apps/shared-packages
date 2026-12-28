/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * `RichTextEditor` draws `react-native-webview`, which has no react-native-web
 * build. The native mapping is covered by `RichTextEditor.native.test.tsx`.
 *
 * What the browser leaves in the editor that the editor must clean up
 * (FUT-6539), run in a real Chromium by `test-storybook`:
 *
 * - a selection across two blocks, typed over, may make Chromium wrap the
 *   moved text in a `<span style="…">` and copy its style onto a format
 *   (`<em style="…">`); a paste of styled html does the same. Every element
 *   only loses its style in the DOM, so the browser's own undo still restores
 *   the markup exactly, and the value the host receives has no span or style;
 * - a list item emptied by deleting its text is an empty value, not html;
 * - a host value's inline style is dropped on the first render, as an input
 *   drops it, so the first keystroke changes only what was typed (FUT-6581).
 *
 * Each story prints the value the editor emitted under it, so a screenshot
 * shows what the host receives.
 */
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../../test-utils/must';

import { RichTextEditor } from '../RichTextEditor';
import type { RichTextEditorProps } from '../RichTextEditor.types';

const meta: Meta<typeof RichTextEditor> = {
  // Ends in `/Tests`: the ui-stories gate runs only the runner's
  // `*-tests.test.js` files (scripts/ui-stories-gate.mjs).
  title: 'Form/RichTextEditor/Cleanup/Tests',
  component: RichTextEditor,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:RichTextEditor'],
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

const emittedOf = (canvas: ReturnType<typeof within>): string => canvas.getByTestId('emitted').textContent ?? '';

// Chromium keeps the space before `line` as a no-break space.
const plainText = (editor: HTMLElement): string => editor.textContent?.replace(/\s/g, ' ') ?? '';

const MERGE_FIXTURE = '<p><strong>bold</strong> first line</p><p>second <em>ital</em> line</p>';

export const StyleFromABlockMerge: Story = {
  render: () => <EmittedProbe value={MERGE_FIXTURE} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    await waitFor(() => expect(editor.innerHTML).toBe(MERGE_FIXTURE));
    await userEvent.click(editor);

    // The real merge: from `fi|rst` in the first paragraph to `sec|ond` in the
    // second, typed over. `execCommand` runs Chromium's own editing, which
    // copies the moved text's computed style onto a span and onto the `em`.
    const [first, second] = Array.from(editor.querySelectorAll('p'));
    selectAcross(must(first?.childNodes[1], 'first text'), 3, firstText(second), 3);
    document.execCommand('insertText', false, 'X');
    await waitFor(() => expect(plainText(editor)).toBe('bold fiXond ital line'));
    await expect(editor.innerHTML).not.toContain('style=');
    await waitFor(() => expect(emittedOf(canvas)).toContain('fiX'));
    await expect(emittedOf(canvas)).not.toMatch(/span|style=/);

    // The browser's own undo puts the two paragraphs back exactly: no text
    // twice ("first lineline"), no span, no style, and the host hears it.
    document.execCommand('undo');
    await waitFor(() => expect(editor.innerHTML).toBe(MERGE_FIXTURE));
    await waitFor(() => expect(emittedOf(canvas)).toBe(JSON.stringify(MERGE_FIXTURE)));
  },
};

export const StyleFromAPaste: Story = {
  render: () => <EmittedProbe value="<p>ab</p>" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    await waitFor(() => expect(editor.innerHTML).toBe('<p>ab</p>'));
    await userEvent.click(editor);
    const ab = firstText(editor.querySelector('p'));
    selectAcross(ab, 2, ab, 2);

    // Styled html pasted in goes through the same `input` path: a styled span
    // and a styled format.
    document.execCommand('insertHTML', false, '<span style="color: red">y</span><strong style="color: red">z</strong>');
    await waitFor(() => expect(editor.textContent).toBe('abyz'));
    await expect(editor.innerHTML).not.toContain('style=');
    await waitFor(() => expect(emittedOf(canvas)).toContain('z'));
    await expect(emittedOf(canvas)).not.toMatch(/span|style=/);

    // The caret stays where the person typed: the next letter follows the `z`.
    document.execCommand('insertText', false, 'w');
    await waitFor(() => expect(editor.textContent).toBe('abyzw'));

    // The browser's own undo takes the letter, then the paste, back out.
    document.execCommand('undo');
    await waitFor(() => expect(editor.textContent).toBe('abyz'));
    document.execCommand('undo');
    await waitFor(() => expect(editor.innerHTML).toBe('<p>ab</p>'));
    await waitFor(() => expect(emittedOf(canvas)).toBe(JSON.stringify('<p>ab</p>')));
  },
};

const STYLED_VALUE = '<p><span style="color: red">Olá</span> mundo</p>';

export const StyleFromTheInitialValue: Story = {
  render: () => <EmittedProbe value={STYLED_VALUE} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    await waitFor(() => expect(editor.textContent).toBe('Olá mundo'));
    // The first render already shows the text without the host's colour.
    await expect(editor.innerHTML).toBe('<p><span>Olá</span> mundo</p>');

    // One letter typed at the end changes the DOM and the value by that letter only.
    await userEvent.click(editor);
    const trailing = must(editor.querySelector('p')?.lastChild, 'trailing text');
    selectAcross(trailing, trailing.textContent?.length ?? 0, trailing, trailing.textContent?.length ?? 0);
    document.execCommand('insertText', false, '!');
    await waitFor(() => expect(emittedOf(canvas)).toBe(JSON.stringify('<p>Olá mundo!</p>')));
    await expect(editor.innerHTML).toBe('<p><span>Olá</span> mundo!</p>');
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
