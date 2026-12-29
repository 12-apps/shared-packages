import Editor from '@monaco-editor/react';
import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled, useTheme, type Theme } from '@mui/material/styles/index.js';
import type { editor } from 'monaco-editor';
import type { FC} from 'react';
import React, {  } from 'react';

import { makeTestId, resolveCodeEditorProps } from './CodeEditor.helpers';
import { useCodeEditor } from './CodeEditor.hooks';
import type { CodeEditorProps } from './CodeEditor.types';
import { EditorToolbar } from './CodeEditorToolbar';

import { frameStops, loadingInk, placeholderInk } from './CodeEditor.inks';
import { onPage } from '../../../platform/on-page';
import { uiInk } from '../../../tokens/ui-ink';
import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { rem, remPx } from '../../../tokens/relative';
import { ownPaper } from '../../../tokens/own-paper';

// Styled components
const EditorContainer = styled(Paper)(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  background: `linear-gradient(135deg, ${frameStops(theme)[0]} 0%, ${frameStops(theme)[1]} 100%)`,
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${fieldEdge(theme)}`,
  borderRadius: fieldRadius(theme),
  overflow: 'hidden' }));

const EditorWrapper = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'fullscreen' })<{ fullscreen: boolean }>(({ theme, fullscreen }) => ({
  position: 'relative',
  flex: 1,
  minHeight: rem(theme, 200),
  ...(fullscreen && {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: theme.zIndex.modal,
    ...ownPaper(theme) }) }));

const PlaceholderOverlay = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'scheme' })<{ scheme: 'light' | 'dark' }>(({ theme, scheme }) => ({
  position: 'absolute',
  top: theme.spacing(2),
  left: theme.spacing(8),
  // Text the person reads, so the muted ink, held on the editor's own ground (FUT-8230).
  color: placeholderInk(theme, scheme, uiInk(theme).codeEditor[scheme]),
  fontFamily: 'Monaco, Menlo, "Ubuntu Mono", Consolas, source-code-pro, monospace',
  fontSize: rem(theme, 14),
  pointerEvents: 'none',
  userSelect: 'none' }));

// Monaco editor themes
const EditorLoading: FC<{ label: string }> = ({ label }) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      color: loadingInk }}
  >
    <Typography variant="body2">{label}</Typography>
  </Box>
);

const buildEditorOptions = ({
  theme,
  minimap,
  fontPx,
  isWrapped,
  lineNumbers,
  readOnly }: {
  theme: Theme;
  minimap?: boolean;
  /** The `fontSize` prop: design px. */
  fontPx: number;
  isWrapped: boolean;
  lineNumbers: boolean;
  readOnly: boolean;
}): editor.IStandaloneEditorConstructionOptions => ({
    readOnly,
    // Explicitly convert minimap to boolean to ensure Monaco receives a definitive value
    // This prevents undefined from being interpreted differently in various environments
    minimap: { enabled: minimap === true },
    // Monaco takes a px number: the design px, at the document's real type scale.
    fontSize: remPx(theme, fontPx),
    wordWrap: isWrapped ? 'on' : 'off',
    lineNumbers: lineNumbers ? 'on' : 'off',
    scrollBeyondLastLine: false,
    automaticLayout: true,
    tabSize: 2,
    insertSpaces: true,
    folding: true,
    foldingStrategy: 'indentation',
    showFoldingControls: 'mouseover',
    smoothScrolling: true,
    cursorBlinking: 'smooth',
    cursorSmoothCaretAnimation: 'on',
    renderWhitespace: 'selection',
    renderLineHighlight: 'all',
    selectOnLineNumbers: true,
    roundedSelection: true,
    padding: { top: remPx(theme, 16), bottom: remPx(theme, 16) },
    fontFamily: 'Monaco, Menlo, "Ubuntu Mono", Consolas, source-code-pro, monospace',
    fontLigatures: true });

export const CodeEditor: FC<CodeEditorProps> = (componentProps) => {
  const {
    language,
    height,
    theme: themeProp,
    value,
    onChange,
    readOnly,
    lineNumbers,
    minimap,
    fontSize,
    wordWrap,
    showToolbar,
    autoFormat,
    placeholder,
    onSave,
    dataTestId,
    copy } = resolveCodeEditorProps(componentProps);

  const testId = makeTestId(dataTestId);
  const editor = useCodeEditor({ themeProp, wordWrap, autoFormat, readOnly, onSave });

  const muiTheme = useTheme();
  const editorOptions = buildEditorOptions({
    theme: muiTheme,
    minimap,
    fontPx: fontSize,
    isWrapped: editor.isWrapped,
    lineNumbers,
    readOnly });

  return onPage(
    <EditorContainer elevation={2} data-testid={dataTestId || 'code-editor'}>
      {showToolbar && (
        <EditorToolbar
          copy={copy}
          language={language}
          readOnly={readOnly}
          isWrapped={editor.isWrapped}
          isCopied={editor.isCopied}
          isFullscreen={editor.isFullscreen}
          dataTestId={dataTestId}
          onFormat={editor.handleFormat}
          onCopy={editor.handleCopy}
          onWrapToggle={editor.handleWrapToggle}
          onFullscreenToggle={editor.handleFullscreenToggle}
        />
      )}

      <EditorWrapper fullscreen={editor.isFullscreen} data-testid={testId('editor-wrapper')}>
        {placeholder && !value && (
          <PlaceholderOverlay scheme={editor.editorTheme === 'custom-dark' ? 'dark' : 'light'} data-testid={testId('placeholder')}>{placeholder}</PlaceholderOverlay>
        )}

        <Editor
          height={editor.isFullscreen ? '100vh' : (height ?? rem(muiTheme, 400))}
          language={language}
          value={value}
          onChange={(newValue) => onChange?.(newValue || '')}
          theme={editor.editorTheme}
          options={editorOptions}
          beforeMount={editor.handleEditorWillMount}
          onMount={editor.handleEditorDidMount}
          loading={<EditorLoading label={copy.loading} />}
        />
      </EditorWrapper>
    </EditorContainer>,
  );
};
