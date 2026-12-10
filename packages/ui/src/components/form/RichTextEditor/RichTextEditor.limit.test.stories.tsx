/**
 * An input past `maxLength` is refused and says so (FUT-6540), run in a real
 * Chromium by `test-storybook`:
 *
 * - a key typed at the limit is refused in `beforeinput`: the text and the
 *   caret stay, the counter row shows the limit words, and the polite live
 *   region reads them;
 * - an input `beforeinput` did not refuse (`execCommand` fires none) is put
 *   back, with the caret where it was;
 * - the next accepted input (a deletion) clears the words and the region;
 * - a multi-line paste that fits is not refused: its line breaks become
 *   paragraphs, which the counter does not count, and neither does the
 *   measure. One whose characters do not fit is refused.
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

const EmittedProbe = ({ value: initial = '', width = 600, ...props }: Partial<RichTextEditorProps> & { width?: number }) => {
  const [value, setValue] = useState(initial);
  return (
    <Box sx={{ width: '100%', maxWidth: width }}>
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

// What the browser fires before it pastes `pasted`, with the clipboard's text.
const pasteBeforeInput = (editor: HTMLElement, pasted: string): InputEvent => {
  const dataTransfer = new DataTransfer();
  dataTransfer.setData('text/plain', pasted);
  const event = new InputEvent('beforeinput', {
    bubbles: true,
    cancelable: true,
    inputType: 'insertFromPaste',
    dataTransfer,
  });
  editor.dispatchEvent(event);
  return event;
};

const SHORT = '<p>abcdefghij</p>';

export const PastingLines: Story = {
  render: () => <EmittedProbe value={SHORT} maxLength={20} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByTestId('editor-content');
    await waitFor(() => expect(editor.innerHTML).toBe(SHORT));
    await userEvent.click(editor);
    caretAt(must(editor.querySelector('p')?.firstChild, 'text node'), 10);

    // Ten characters on two lines, and on two lines with a blank one between:
    // each fits the ten left, line breaks not counted.
    await expect(pasteBeforeInput(editor, '12345\n67890').defaultPrevented).toBe(false);
    await expect(pasteBeforeInput(editor, '12345\n\n6789').defaultPrevented).toBe(false);
    await waitFor(() => expect(canvas.queryByTestId('editor-limit-reached')).toBeNull());

    // Eleven characters on two lines are one too many: refused whole.
    await expect(pasteBeforeInput(editor, '12345\n678901').defaultPrevented).toBe(true);
    await expect(editor.innerHTML).toBe(SHORT);
    await waitFor(() => expect(canvas.getByTestId('editor-limit-reached')).toHaveTextContent(WORDS));

    // The ten that fit go in as the browser puts them, a paragraph per line:
    // twenty characters, accepted, and the words clear.
    document.execCommand('insertHTML', false, '12345</p><p>67890');
    await waitFor(() => expect(canvas.getByTestId('editor-counter')).toHaveTextContent('20/20'));
    await waitFor(() => expect(canvas.queryByTestId('editor-limit-reached')).toBeNull());
    await expect(canvas.getByTestId('emitted').textContent).toContain('67890');
  },
};

// Where the text and the counter sit: the words coming and going move neither.
const layoutOf = (canvas: ReturnType<typeof within>) => {
  const counter = canvas.getByTestId('editor-counter').getBoundingClientRect();
  return {
    textTop: canvas.getByTestId('editor-content').getBoundingClientRect().top,
    counter: { top: counter.top, left: counter.left },
  };
};

// Widths where the toolbar wraps: the words beside the counter, on its row,
// and no row added or taken away when they appear (FUT-6540, round 1).
const NoShiftPlay: Story['play'] = async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const editor = canvas.getByTestId('editor-content');
  await waitFor(() => expect(editor.innerHTML).toBe(AT_LIMIT));
  await userEvent.click(editor);
  caretAt(must(editor.querySelector('p')?.firstChild, 'text node'), TEXT.length);
  const before = layoutOf(canvas);

  await userEvent.keyboard('Z');
  const words = await waitFor(() => canvas.getByTestId('editor-limit-reached'));
  await expect(layoutOf(canvas)).toEqual(before);
  const wordsBox = words.getBoundingClientRect();
  const counterBox = canvas.getByTestId('editor-counter').getBoundingClientRect();
  await expect(Math.abs(wordsBox.top + wordsBox.height / 2 - (counterBox.top + counterBox.height / 2))).toBeLessThan(2);
  await expect(wordsBox.right).toBeLessThanOrEqual(counterBox.left);

  await userEvent.keyboard('{Backspace}');
  await waitFor(() => expect(canvas.queryByTestId('editor-limit-reached')).toBeNull());
  await expect(layoutOf(canvas)).toEqual(before);
};

const FIVE_BUTTONS = {
  bold: true,
  italic: true,
  underline: true,
  strikethrough: false,
  orderedList: true,
  unorderedList: true,
  link: false,
  image: false,
  codeBlock: false,
  quote: false,
} as const;

export const NoShiftAt400: Story = {
  render: () => <EmittedProbe value={AT_LIMIT} maxLength={LIMIT} width={400} />,
  play: NoShiftPlay,
};

export const NoShiftAt460WithFiveButtons: Story = {
  render: () => <EmittedProbe value={AT_LIMIT} maxLength={LIMIT} width={460} toolbar={FIVE_BUTTONS} />,
  play: NoShiftPlay,
};

// A host's long field, full to 4000, across the whole width: a browser at each
// screen width types one key past it (layout measurements, no play).
const FULL_4000 = `<p>${'Promoção de verão. '.repeat(220).slice(0, 4000)}</p>`;

export const MeasureDefault: Story = {
  render: () => <EmittedProbe value={FULL_4000} maxLength={4000} width={4000} />,
};

export const MeasureFiveButtons: Story = {
  render: () => <EmittedProbe value={FULL_4000} maxLength={4000} width={4000} toolbar={FIVE_BUTTONS} />,
};
