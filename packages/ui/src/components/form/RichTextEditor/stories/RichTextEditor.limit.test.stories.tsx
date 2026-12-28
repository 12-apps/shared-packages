/**
 * WEB ONLY (this folder is outside the native Storybook's globs): the native
 * `RichTextEditor` draws `react-native-webview`, which has no react-native-web
 * build. The native mapping is covered by `RichTextEditor.native.test.tsx`.
 *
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
 *   measure. One whose characters do not fit is refused;
 * - the words take no space in the toolbar: at rest it is one row where the
 *   buttons and the counter fit, and they appear beside the counter on its
 *   row without moving the counter, a row or the text. Where that row has no
 *   room for them they are not drawn at all: nothing covers the text or the
 *   caret, and the red counter and the live region say it.
 *
 * Each story prints the value the editor emitted under it.
 */
import Box from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { PT_BR_UI_LABELS } from '../../../../pt-BR.labels';
import { must } from '../../../../test-utils/must';

import { RichTextEditor } from '../RichTextEditor';
import type { RichTextEditorProps } from '../RichTextEditor.types';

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

// Where the text, the toolbar and the counter sit: the words coming and going
// move none of them.
const layoutOf = (canvas: ReturnType<typeof within>) => {
  const counter = canvas.getByTestId('editor-counter').getBoundingClientRect();
  return {
    textTop: canvas.getByTestId('editor-content').getBoundingClientRect().top,
    toolbarHeight: canvas.getByTestId('editor-toolbar').getBoundingClientRect().height,
    counter: { top: counter.top, left: counter.left, right: counter.right },
  };
};

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

// At rest the toolbar is one row, as it is with no limit at all: the counter
// sits on the buttons' row and adds no space for words it is not showing
// (FUT-6540, round 2: a held copy of the words once wrapped it to a 2nd row).
const expectOneRowAtRest = async (canvas: ReturnType<typeof within>, reference: ReturnType<typeof within>) => {
  const toolbar: HTMLElement = canvas.getByTestId('editor-toolbar');
  const counter = canvas.getByTestId('editor-counter').getBoundingClientRect();
  const centres = Array.from(toolbar.querySelectorAll('button'), (button: HTMLButtonElement) => {
    const box = button.getBoundingClientRect();
    return box.top + box.height / 2;
  });
  for (const centre of centres) await expect(Math.abs(centre - (counter.top + counter.height / 2))).toBeLessThan(1);
  await expect(toolbar.getBoundingClientRect().height).toBe(
    reference.getByTestId('editor-toolbar').getBoundingClientRect().height,
  );
};

// Nothing is drawn over the caret: the topmost element at its centre is the
// text area's own content.
const expectCaretUncovered = async (canvas: ReturnType<typeof within>) => {
  const caret = must(window.getSelection(), 'selection').getRangeAt(0).getBoundingClientRect();
  const hit = document.elementFromPoint(caret.left + caret.width / 2, caret.top + caret.height / 2);
  await expect(canvas.getByTestId('editor-content').contains(hit)).toBe(true);
};

// The words are drawn out of flow, beside the counter on its row, where they
// fit there. Where they do not, nothing is drawn (round 4). Either way the
// caret is uncovered, and visible words stay inside the toolbar (which the
// text scrolls under), never on a button, never past the editor.
const expectWordsOnTheCounter = async (canvas: ReturnType<typeof within>, words: HTMLElement) => {
  const box = words.getBoundingClientRect();
  const counter = canvas.getByTestId('editor-counter').getBoundingClientRect();
  const editor = canvas.getByTestId('rich-text-editor').getBoundingClientRect();
  const bar = canvas.getByTestId('editor-toolbar').getBoundingClientRect();
  await expect(getComputedStyle(words).position).toBe('absolute');
  await expectCaretUncovered(canvas);
  if (words.dataset.placement === 'hidden') {
    await expect(getComputedStyle(words).visibility).toBe('hidden');
    return;
  }
  await expect(getComputedStyle(words).visibility).toBe('visible');
  await expect(box.top >= bar.top && box.bottom <= bar.bottom).toBe(true);
  await expect(Math.abs(box.top + box.height / 2 - (counter.top + counter.height / 2))).toBeLessThan(2);
  const gap = words.dataset.placement === 'before' ? counter.left - box.right : box.left - counter.right;
  await expect(gap).toBeGreaterThan(0);
  await expect(gap).toBeLessThan(16);
  const toolbarEl: HTMLElement = canvas.getByTestId('editor-toolbar');
  for (const button of Array.from(toolbarEl.querySelectorAll('button'))) {
    await expect(overlaps(box, button.getBoundingClientRect())).toBe(false);
  }
  await expect(box.left >= editor.left && box.right <= editor.right && box.bottom <= editor.bottom).toBe(true);
};

// Widths where the toolbar is one row on main: it stays one row at rest, and
// no row is added or taken away when the words appear (FUT-6540, rounds 1-2).
// `placement` is where the words go at that width: beside the counter where
// its row has room, else `hidden` (round 4).
const noShiftPlay = (placement: 'before' | 'hidden'): Story['play'] => async ({ canvasElement }) => {
  const canvas = within(within(canvasElement).getByTestId('probe'));
  const reference = within(within(canvasElement).getByTestId('reference'));
  const editor = canvas.getByTestId('editor-content');
  await waitFor(() => expect(editor.innerHTML).toBe(AT_LIMIT));
  await expectOneRowAtRest(canvas, reference);
  await userEvent.click(editor);
  caretAt(must(editor.querySelector('p')?.firstChild, 'text node'), TEXT.length);
  const before = layoutOf(canvas);

  await userEvent.keyboard('Z');
  const words = await waitFor(() => canvas.getByTestId('editor-limit-reached'));
  await expect(layoutOf(canvas)).toEqual(before);
  await expect(words.dataset.placement).toBe(placement);
  await expectWordsOnTheCounter(canvas, words);

  await userEvent.keyboard('{Backspace}');
  await waitFor(() => expect(canvas.queryByTestId('editor-limit-reached')).toBeNull());
  // One character fewer narrows the counter's text: its row and its right
  // edge, where the spacer pushes it, stay.
  const kept = ({ textTop, toolbarHeight, counter }: ReturnType<typeof layoutOf>) => [textTop, toolbarHeight, counter.top, counter.right];
  await expect(kept(layoutOf(canvas))).toEqual(kept(before));
};

// The editor under test, and the same editor with no limit: the toolbar
// height a counter that adds no row leaves unchanged.
const NoShiftProbe = ({ width, toolbar, labels }: Pick<RichTextEditorProps, 'toolbar' | 'labels'> & { width: number }) => (
  <>
    <Box data-testid="probe">
      <EmittedProbe value={AT_LIMIT} maxLength={LIMIT} width={width} toolbar={toolbar} labels={labels} />
    </Box>
    <Box data-testid="reference" sx={{ width: '100%', maxWidth: width, mt: 2 }}>
      <RichTextEditor value={AT_LIMIT} toolbar={toolbar} labels={labels} height={120} />
    </Box>
  </>
);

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

// Too narrow for the words beside the counter: none are drawn.
export const NoShiftAt400: Story = {
  render: () => <NoShiftProbe width={400} />,
  play: noShiftPlay('hidden'),
};

// Room left of the counter: the words sit there, on its row.
export const NoShiftAt600: Story = {
  render: () => <NoShiftProbe width={600} />,
  play: noShiftPlay('before'),
};

export const NoShiftAt460WithFiveButtons: Story = {
  // The pt-BR words, the longest pack's: a held copy of them wrapped this row.
  render: () => <NoShiftProbe width={460} toolbar={FIVE_BUTTONS} labels={PT_BR_UI_LABELS.richTextEditor} />,
  play: noShiftPlay('hidden'),
};

// A host's long field, full to 4000, across the whole width: a browser at each
// screen width types one key past it (layout measurements, no play).
const FULL_4000 = `<p>${'Promoção de verão. '.repeat(220).slice(0, 4000)}</p>`;

export const MeasureDefault: Story = {
  tags: ['!autodocs'],
  render: () => <EmittedProbe value={FULL_4000} maxLength={4000} width={4000} />,
};

export const MeasureFiveButtons: Story = {
  tags: ['!autodocs'],
  render: () => <EmittedProbe value={FULL_4000} maxLength={4000} width={4000} toolbar={FIVE_BUTTONS} />,
};
