/**
 * An input past `maxLength` is refused and says so (FUT-6540), run in a real
 * Chromium by `test-storybook`:
 *
 * - a key typed at the limit is refused in `beforeinput`: the text and the
 *   caret stay, the counter row shows the limit words, and the polite live
 *   region reads them;
 * - an input `beforeinput` did not refuse (`execCommand` fires none) is put
 *   back, with the caret where it was;
 * - the next accepted input (a deletion) clears the words and the region.
 *
 * Each story prints the value the editor emitted under it.
 */
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { must } from '../../../test-utils/must';

import { RichTextEditor } from './RichTextEditor';
import type { RichTextEditorProps } from './RichTextEditor.types';

const meta: Meta<typeof RichTextEditor> = {
  // Ends in `/Tests`: the ui-stories gate runs only the runner's
  // `*-tests.test.js` files (scripts/ui-stories-gate.mjs).
  title: 'Form/RichTextEditor/Limit/Tests',
  component: RichTextEditor,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'test', 'component:RichTextEditor'],
};

export default meta;
export type Story = StoryObj<typeof meta>;

// The limit is exactly this text's length.
const AT_LIMIT = '<p>Promoção de verão: frete grátis hoje!!</p>';
const TEXT = 'Promoção de verão: frete grátis hoje!!';
const LIMIT = TEXT.length;
const WORDS = 'Character limit reached';

const EmittedProbe = ({ value: initial = '', ...props }: Partial<RichTextEditorProps>) => {
  const [value, setValue] = useState(initial);
  return (
    <Box sx={{ width: '100%', maxWidth: 600 }}>
      <RichTextEditor {...props} value={initial} onChange={setValue} height={120} />
      <Box component="pre" data-testid="emitted" sx={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>
        {JSON.stringify(value)}
      </Box>
    </Box>
  );
};

const caretAt = (node: Node, offset: number) => {
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  const selection = must(window.getSelection(), 'selection');
  selection.removeAllRanges();
  selection.addRange(range);
};

const caretOffset = (): { node: Node | null; offset: number } => {
  const selection = must(window.getSelection(), 'selection');
  return { node: selection.anchorNode, offset: selection.anchorOffset };
};

// The editor full to its limit, untouched: a screenshot types one more key.
export const AtTheLimit: Story = {
  render: () => <EmittedProbe value={AT_LIMIT} maxLength={LIMIT} />,
};

export const TypingPastTheLimit: Story = {
  render: () => <EmittedProbe value={AT_LIMIT} maxLength={LIMIT} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    const status = canvas.getByRole('status');
    await waitFor(() => expect(editor.innerHTML).toBe(AT_LIMIT));
    await userEvent.click(editor);

    // A key at the limit, mid-text: refused before the DOM changes.
    const text = must(editor.querySelector('p')?.firstChild, 'text node');
    caretAt(text, 8);
    await userEvent.keyboard('Z');
    await expect(editor.innerHTML).toBe(AT_LIMIT);
    await expect(caretOffset()).toEqual({ node: text, offset: 8 });
    await waitFor(() => expect(canvas.getByTestId('editor-limit-reached')).toHaveTextContent(WORDS));
    await expect(status).toHaveTextContent(WORDS);
    await expect(canvas.getByTestId('editor-counter')).toHaveTextContent(`${LIMIT}/${LIMIT}`);

    // An input with no `beforeinput` to refuse it: put back, caret kept.
    document.execCommand('insertText', false, 'XY');
    await waitFor(() => expect(editor.textContent).toBe(TEXT));
    const restored = must(editor.querySelector('p')?.firstChild, 'restored text');
    await expect(caretOffset()).toEqual({ node: restored, offset: 8 });
    await expect(status).toHaveTextContent(WORDS);
    await expect(canvas.getByTestId('emitted').textContent).toBe(JSON.stringify(AT_LIMIT));

    // A deletion is accepted, and clears the words and the region.
    await userEvent.keyboard('{Backspace}');
    await waitFor(() => expect(editor.textContent).toBe(TEXT.slice(0, 7) + TEXT.slice(8)));
    await waitFor(() => expect(canvas.queryByTestId('editor-limit-reached')).toBeNull());
    await expect(status.textContent).toBe('');
  },
};
