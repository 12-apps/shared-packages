import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { resolveLabels } from '../../../utils/resolve-labels';
import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import React, { forwardRef, useMemo } from 'react';

import type { Theme } from '@mui/material/styles/index.js';
import { useRichTextEditor } from './RichTextEditor.hooks';
import { DEFAULT_TOOLBAR_FORMATS, limitWordsOf } from './RichTextEditor.base';
import { codeGround, hintInk, linkInk, quoteGround, textInk } from './RichTextEditor.inks';
import { RICH_TEXT_FOCUS_RING, RICH_TEXT_HEIGHT_PX } from './RichTextEditor.metrics';
import type { RichTextEditorProps, ToolbarConfig } from './RichTextEditor.types';
import { RichTextEditorToolbar } from './RichTextEditorToolbar';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { rem } from '../../../tokens/relative';
import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { asPage } from '../../../platform/as-page';

const DEFAULT_TOOLBAR: Required<Omit<ToolbarConfig, 'customItems'>> & Pick<ToolbarConfig, 'customItems'> = {
  ...DEFAULT_TOOLBAR_FORMATS,
  customItems: [] };

const RICH_TEXT_DEFAULTS: Partial<RichTextEditorProps> = {
  value: '',
  disabled: false,
  readOnly: false,
  toolbar: {} };

// Strips explicitly-undefined props before the merge, so `prop={undefined}`
// still falls back to the default as a destructuring default would.
const definedProps = (props: RichTextEditorProps): Partial<RichTextEditorProps> =>
  Object.fromEntries(
    Object.entries(props).filter(([, v]) => v !== undefined),
  ) as Partial<RichTextEditorProps>;

// Simple inline formats are a tag swap; lists and the value-carrying formats
// need their own handling. This was one nine-case switch.
const editorContentSx = (theme: Theme, disabled: boolean, placeholder?: string, height?: string | number) => ({
  // A number is design px, converted here where it is read (300 when the
  // caller gives none); a string is any CSS length, used as-is.
  minHeight: typeof height === 'string' ? height : rem(theme, height ?? RICH_TEXT_HEIGHT_PX),
  p: 2,
  outline: 'none',
  cursor: disabled ? 'not-allowed' : 'text',
  // While empty, the hint and the first empty block (`<p><br></p>`,
  // `<div><br></div>`) share one grid cell: the row takes the taller of the two,
  // so a hint that wraps is never clipped and clearing never changes the height,
  // and the caret stays on the hint's line (FUT-6427). A lone `<br>` is an
  // element too, but the browser lays it out as text, in an anonymous grid item
  // that takes the first free cell: the zero-wide first column, on the hint's row.
  '&[data-empty="true"]': { display: 'grid', gridTemplateColumns: '0px 1fr' },
  '&[data-empty="true"] > *': { gridArea: '1 / 2' },
  // Any later empty block takes a row of its own, below. Grid items keep both
  // margins where the block flow collapses them into one, so the top one goes.
  '&[data-empty="true"] > * + *': { gridRow: 'auto', marginTop: 0 },
  '&[data-empty="true"]::before': {
    content: `"${placeholder}"`,
    gridArea: '1 / 2',
    // A hint is text the person reads, so it takes the muted text ink, held at
    // the theme's contrast on the paper; `text.disabled` is for inactive
    // controls (FUT-6541).
    color: hintInk(theme),
    pointerEvents: 'none' },
  // Two empty lines or more (Enter, Shift+Enter) are lines the person made: the
  // hint goes and the lines stack as they do once there is text.
  '&[data-empty="true"]:has(> * + *)': { display: 'block' },
  '&[data-empty="true"]:has(> * + *)::before': { content: 'none' },
  '& p': {
    margin: `${rem(theme, 8)} 0`,
    '&:first-of-type': { marginTop: 0 },
    '&:last-of-type': { marginBottom: 0 } },
  '& ul, & ol': { marginLeft: theme.spacing(2) },
  '& blockquote': {
    borderLeft: `${rem(theme, 4)} solid ${theme.palette.primary.main}`,
    paddingLeft: theme.spacing(2),
    margin: `${theme.spacing(1)} 0`,
    fontStyle: 'italic',
    backgroundColor: quoteGround(theme) },
  '& pre': {
    backgroundColor: codeGround(theme),
    padding: theme.spacing(1),
    borderRadius: 1,
    fontFamily: 'Monaco, Menlo, "Ubuntu Mono", monospace',
    fontSize: rem(theme, 14),
    overflow: 'auto' },
  '& a': { color: linkInk(theme), textDecoration: 'underline' } });

const shellSx = (theme: Theme, isFocused: boolean, disabled: boolean) => ({
  border: `1px solid ${fieldEdge(theme)}`,
  borderRadius: fieldRadiusPx(theme),
  color: textInk(theme),
  // `clip` rounds the corners like `hidden` but makes no scroll container, so
  // the toolbar can stay stuck to the page's scroll (FUT-6451); a browser
  // without it keeps `hidden` and a toolbar that scrolls with the text.
  overflow: 'hidden',
  '@supports (overflow: clip)': { overflow: 'clip' },
  // The toolbar sizes its buttons by the editor's own width, not the viewport's.
  // Its own content no longer gives it a width, so it asks for its parent's: in a
  // flex parent that centres, it would be zero wide.
  containerType: 'inline-size',
  width: '100%',
  boxSizing: 'border-box',
  // The sticky toolbar's z-index stays inside the editor, so it never draws
  // over a host's own overlays (FUT-6451).
  isolation: 'isolate',
  transition: 'border-color 0.2s ease-in-out',
  ...(isFocused && {
    borderColor: theme.palette.primary.main,
    boxShadow: `0 0 0 ${rem(theme, RICH_TEXT_FOCUS_RING.width)} ${alpha(theme.palette.primary.main, RICH_TEXT_FOCUS_RING.alpha)}` }),
  ...(disabled && {
    backgroundColor: theme.palette.action.disabledBackground,
    color: theme.palette.text.disabled }) });

// The undo history's marker (RichTextEditor.history.ts): laid out, since the
// browser edits only what is rendered, but never seen, hit or read out.
const historyMarkerSx = {
  position: 'fixed',
  top: 0,
  left: 0,
  overflow: 'hidden',
  whiteSpace: 'nowrap',
  clipPath: 'inset(50%)',
  opacity: 0,
  pointerEvents: 'none',
} as const;

const HistoryMarker = forwardRef<HTMLDivElement, { editable: boolean }>(({ editable }, ref) => (
  <Box ref={ref} contentEditable={editable} aria-hidden="true" tabIndex={-1} sx={historyMarkerSx} />
));
HistoryMarker.displayName = 'RichTextEditorHistoryMarker';

// The polite live region for the limit (FUT-6540): set on the first refused
// input of a burst and cleared by the next accepted one, so a screen reader
// hears it once.
const LimitStatus = ({ message }: { message: string }) => (
  <Box role="status" aria-live="polite" data-testid="editor-limit-status" sx={VISUALLY_HIDDEN_SX}>
    {message}
  </Box>
);

const Editor = forwardRef<HTMLDivElement, RichTextEditorProps>(
  (editorProps, ref) => {
    const {
      value,
      onChange,
      placeholder: placeholderProp,
      labels: labelOverrides,
      disabled,
      readOnly,
      toolbar,
      height,
      maxLength,
      onFocus,
      onBlur,
      className,
      'data-testid': testId,
      'aria-label': ariaLabel,
      'aria-describedby': ariaDescribedBy,
      ...props
    } = { ...RICH_TEXT_DEFAULTS, ...definedProps(editorProps) } as RichTextEditorProps;

    const theme = useTheme();
    const labels = resolveLabels(EN_US_UI_LABELS.richTextEditor, labelOverrides);
    const placeholder = placeholderProp ?? labels.placeholder;
    const toolbarConfig = useMemo(() => ({ ...DEFAULT_TOOLBAR, ...toolbar }), [toolbar]);
    const editor = useRichTextEditor({
      value,
      onChange,
      onFocus,
      onBlur,
      disabled,
      readOnly,
      maxLength,
      toolbarConfig });

    return (
      <Paper
        ref={ref}
        className={className}
        data-testid={testId || 'rich-text-editor'}
        elevation={1}
        sx={shellSx(theme, editor.isFocused, Boolean(disabled))}
        {...props}
      >
        <RichTextEditorToolbar
          config={toolbarConfig}
          disabled={Boolean(disabled)}
          readOnly={Boolean(readOnly)}
          maxLength={maxLength}
          characterCount={editor.characterCount}
          limitReached={editor.limitReached}
          activeFormats={editor.activeFormats}
          editorRef={editor.editorRef}
          onFormat={editor.applyFormat}
          labels={labels}
        />

        <Box
          ref={editor.editorRef}
          contentEditable={!disabled && !readOnly}
          onInput={editor.handleContentChange}
          onPaste={editor.handlePaste}
          onKeyDown={editor.handleKeyDown}
          onFocus={editor.handleFocus}
          onBlur={editor.handleBlur}
          role="textbox"
          aria-label={ariaLabel || labels.ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-multiline="true"
          tabIndex={disabled ? -1 : 0}
          data-testid="editor-content"
          data-empty={editor.isEmpty}
          suppressContentEditableWarning
          sx={editorContentSx(theme, Boolean(disabled), placeholder, height)}
        />

        <HistoryMarker ref={editor.markerRef} editable={!disabled && !readOnly} />
        {maxLength ? <LimitStatus message={editor.limitReached ? limitWordsOf(labels) : ''} /> : null}
      </Paper>
    );
  },
);

Editor.displayName = 'RichTextEditor';

export const RichTextEditor = asPage(Editor);

export default RichTextEditor;