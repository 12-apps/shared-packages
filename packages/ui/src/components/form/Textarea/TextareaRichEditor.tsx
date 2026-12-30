import Code from '@mui/icons-material/Code';
import FormatBold from '@mui/icons-material/FormatBold';
import FormatColorFill from '@mui/icons-material/FormatColorFill';
import FormatColorText from '@mui/icons-material/FormatColorText';
import FormatItalic from '@mui/icons-material/FormatItalic';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import FormatListNumbered from '@mui/icons-material/FormatListNumbered';
import FormatQuote from '@mui/icons-material/FormatQuote';
import FormatUnderlined from '@mui/icons-material/FormatUnderlined';
import Link from '@mui/icons-material/Link';
import Box from '@mui/material/Box/index.js';
import Divider from '@mui/material/Divider/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import { styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React, { useEffect, useRef, useState } from 'react';

import { boxPaints, engagedLine, errorWord, floatAnimation, focusRingStyles, getColorFromTheme, GLASS, paperGlass, placeholderWord, typedWord } from './Textarea.styles';
import type { RichEditorToolbarCopy } from '../../../copy';
import { EN_US_RICH_EDITOR_TOOLBAR_COPY } from '../../../en-US.form';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height';
import { roleWordOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { rem, rems } from '../../../tokens/relative';
import { roleWash, roleWashWord } from '../../../tokens/role-paint';

/** The share of the paper the editor shows under the pointer where it is not glass. */
const EDITOR_HOVER = 0.9;

/** The wash of a format that applies at the caret, and of a button under the pointer. */
const BUTTON_WASH = { active: 0.1, hover: 0.15 } as const;

/** The icons on a glass toolbar, which the fill around shows through: held on the pane, and on a button's washes over it. */
const iconsOnGlass = (theme: Theme) => {
  const { primary, text } = theme.palette;
  const pane = paperGlass(theme, GLASS.rest);
  const washes = Object.values(BUTTON_WASH).map((share) => roleWash(primary, share));
  return { '--rich-icon': wordOnPaint(theme, text.secondary, [pane]), '--rich-icon-on': wordOnPaint(theme, roleWashWord(primary), [pane, washes], primary.main) };
};

const RichToolbar = styled(Box)<{ glass?: boolean }>(({ theme, glass }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  padding: theme.spacing(1),
  borderRadius: `${fieldRadius(theme)}px ${fieldRadius(theme)}px 0 0`,
  borderBottom: `1px solid ${theme.palette.divider}`,
  background: glass ? paperGlass(theme, GLASS.rest) : theme.palette.background.paper,
  ...(glass && {
    ...iconsOnGlass(theme),
    backdropFilter: `blur(${rem(theme, 15)})` }),
  '& .MuiDivider-root': {
    height: rem(theme, 24),
    margin: `0 ${theme.spacing(1)}` } }));

const ToolbarButton = styled(IconButton, {
  shouldForwardProp: (prop) => prop !== 'active' })<{ active?: boolean }>(({ theme, active }) => ({
  padding: theme.spacing(0.75),
  borderRadius: theme.spacing(0.5),
  color: active ? `var(--rich-icon-on, ${roleWashWord(theme.palette.primary)})` : `var(--rich-icon, ${theme.palette.text.secondary})`,
  backgroundColor: active ? roleWash(theme.palette.primary, BUTTON_WASH.active) : 'transparent',
  transition: 'all 0.2s ease',
  position: 'relative',
  overflow: 'hidden',
  // The ripple spreads under the icon, never over it.
  isolation: 'isolate',

  '&::before': {
    zIndex: -1,
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: roleWash(theme.palette.primary, 0.3),
    transform: 'translate(-50%, -50%)',
    transition: 'width 0.3s, height 0.3s' },

  '&:hover': {
    color: `var(--rich-icon-on, ${roleWashWord(theme.palette.primary)})`,
    backgroundColor: roleWash(theme.palette.primary, BUTTON_WASH.hover),
    transform: `translateY(${rem(theme, -1)})`,
    animation: `${floatAnimation(theme)} 1.5s ease-in-out infinite`,

    '&::before': {
      width: '100%',
      height: '100%' } },

  '&:active': {
    transform: 'scale(0.95)' } }));

const CharacterCount = styled(Box)<{ limit?: number; count: number }>(({ theme, limit, count }) => {
  const isWarning = limit && count > limit * 0.8;
  const isError = limit && count > limit;
  const pane = paperGlass(theme, 0.8);

  return {
    position: 'absolute',
    bottom: theme.spacing(1),
    right: theme.spacing(1),
    fontSize: rem(theme, 12),
    color: isError
      ? errorWord(theme, [pane])
      : isWarning
        ? roleWordOnPaint(theme, theme.palette.warning, [pane])
        : wordOnPaint(theme, theme.palette.text.secondary, [pane]),
    padding: rems(theme, 2, 6),
    borderRadius: theme.spacing(0.5),
    backgroundColor: pane,
    backdropFilter: `blur(${rem(theme, 10)})`,
    transition: 'all 0.3s ease' };
});

const ContentEditableDiv = styled('div')<{
  error?: boolean;
  focused?: boolean;
  glass?: boolean;
  customColor?: string;
  theme?: Theme;
}>(({ theme, error, focused, glass, customColor = 'primary' }) => {
  if (!theme) return {};
  const colorPalette = getColorFromTheme(theme, customColor);
  const paints = boxPaints(theme, glass, EDITOR_HOVER);
  // The edge's colour once the field is engaged: the error's, else the accent.
  const engaged = engagedLine(theme, colorPalette, error, paints);

  return {
    minHeight: rem(theme, 120),
    padding: theme.spacing(1.5),
    borderRadius: `0 0 ${fieldRadius(theme)}px ${fieldRadius(theme)}px`,
    border: `${FIELD_BORDER_WIDTH}px solid ${error || focused ? engaged : fieldEdge(theme)}`,
    borderTop: 'none',
    backgroundColor: glass ? paperGlass(theme, GLASS.rest) : theme.palette.background.paper,
    color: typedWord(theme, paints, glass),
    fontFamily: theme.typography.fontFamily,
    fontSize: rem(theme, 16),
    lineHeight: 1.5,
    outline: 'none',
    transition: 'all 0.3s ease',
    cursor: 'text',

    ...(glass && {
      backdropFilter: `blur(${rem(theme, 20)})` }),

    '&:hover': {
      backgroundColor: paperGlass(theme, glass ? GLASS.hover : EDITOR_HOVER) },

    // Focused, the 1px edge doubles inside the box (an inset shadow, so nothing
    // moves), as every other field's does, under the halo.
    '&:focus': focusRingStyles(theme, colorPalette, error, paints),

    '& > *': {
      margin: '0.5em 0' },

    '&[contenteditable="true"]:empty::before': {
      content: 'attr(data-placeholder)',
      ...placeholderWord(theme, paints) } };
});

// Rich text formatting functions
const formatText = (command: string, value?: string) => {
  document.execCommand(command, false, value);
};

// Editable state: what is typed, how long it is, and which formats apply at the
// caret. Kept apart from the markup below.
const useRichEditorState = ({
  value,
  onChange }: {
  value?: string;
  onChange?: (html: string) => void;
}) => {
  const [focused, setFocused] = useState(false);
  const [characterCount, setCharacterCount] = useState(0);
  const [activeFormats, setActiveFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
    list: false,
    orderedList: false,
    quote: false,
    code: false });
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (contentRef.current && value !== undefined) {
      if (contentRef.current.innerHTML !== value) {
        contentRef.current.innerHTML = value;
      }
      setCharacterCount(contentRef.current.innerText.length);
    }
  }, [value]);

  const handleInput = () => {
    if (contentRef.current) {
      const html = contentRef.current.innerHTML;
      onChange?.(html);
      setCharacterCount(contentRef.current.innerText.length);
      updateActiveFormats();
    }
  };

  const updateActiveFormats = () => {
    setActiveFormats({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      list: document.queryCommandState('insertUnorderedList'),
      orderedList: document.queryCommandState('insertOrderedList'),
      quote: false,
      code: false });
  };

  const handleFormat = (command: string, value?: string) => {
    formatText(command, value);
    updateActiveFormats();
    contentRef.current?.focus();
  };

  return {
    focused,
    setFocused,
    characterCount,
    activeFormats,
    contentRef,
    handleInput,
    handleFormat,
    updateActiveFormats };
};

const InlineFormatButtons: React.FC<{
  copy: RichEditorToolbarCopy;
  activeFormats: Record<string, boolean>;
  onCommand: (command: string, value?: string) => void;
}> = ({ copy, activeFormats, onCommand }) => (
  <>
    <Tooltip title={copy.bold} arrow>
      <ToolbarButton
        size="small"
        active={activeFormats.bold}
        onClick={() => onCommand('bold')}
      >
        <FormatBold fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.italic} arrow>
      <ToolbarButton
        size="small"
        active={activeFormats.italic}
        onClick={() => onCommand('italic')}
      >
        <FormatItalic fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.underline} arrow>
      <ToolbarButton
        size="small"
        active={activeFormats.underline}
        onClick={() => onCommand('underline')}
      >
        <FormatUnderlined fontSize="small" />
      </ToolbarButton>
    </Tooltip>

  </>
);

const BlockFormatButtons: React.FC<{
  copy: RichEditorToolbarCopy;
  activeFormats: Record<string, boolean>;
  onCommand: (command: string, value?: string) => void;
}> = ({ copy, activeFormats, onCommand }) => (
  <>
    <Divider orientation="vertical" flexItem />

    <Tooltip title={copy.bulletList} arrow>
      <ToolbarButton
        size="small"
        active={activeFormats.list}
        onClick={() => onCommand('insertUnorderedList')}
      >
        <FormatListBulleted fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.numberedList} arrow>
      <ToolbarButton
        size="small"
        active={activeFormats.orderedList}
        onClick={() => onCommand('insertOrderedList')}
      >
        <FormatListNumbered fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Divider orientation="vertical" flexItem />

    <Tooltip title={copy.quote} arrow>
      <ToolbarButton size="small" onClick={() => onCommand('formatBlock', 'blockquote')}>
        <FormatQuote fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.code} arrow>
      <ToolbarButton size="small" onClick={() => onCommand('formatBlock', 'pre')}>
        <Code fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Divider orientation="vertical" flexItem />

    <Tooltip title={copy.insertLink} arrow>
      <ToolbarButton
        size="small"
        onClick={() => {
          const url = window.prompt(copy.linkPrompt);
          if (url) onCommand('createLink', url);
        }}
      >
        <Link fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.textColor} arrow>
      <ToolbarButton size="small">
        <FormatColorText fontSize="small" />
      </ToolbarButton>
    </Tooltip>

    <Tooltip title={copy.backgroundColor} arrow>
      <ToolbarButton size="small">
        <FormatColorFill fontSize="small" />
      </ToolbarButton>
    </Tooltip>
  </>
);

// The formatting buttons. Split out so the editor body is state, handlers and
// the editable region.
const EditorToolbar: React.FC<{
  copy: RichEditorToolbarCopy;
  glass?: boolean;
  activeFormats: Record<string, boolean>;
  onCommand: (command: string, value?: string) => void;
}> = ({ copy, glass, activeFormats, onCommand }) => (
  <RichToolbar glass={glass}>
    <InlineFormatButtons copy={copy} activeFormats={activeFormats} onCommand={onCommand} />
    <BlockFormatButtons copy={copy} activeFormats={activeFormats} onCommand={onCommand} />
  </RichToolbar>
);

export const TextareaRichEditor: React.FC<{
  /**
   * The ten toolbar buttons' tooltips — which are also their accessible names,
   * since every one of them is a glyph — plus the link prompt. REQUIRED: this
   * package ships no default copy.
   */
  copy: RichEditorToolbarCopy;
  value?: string;
  onChange?: (html: string) => void;
  placeholder?: string;
  error?: boolean;
  glass?: boolean;
  color?: string;
  characterLimit?: number;
}> = ({ copy, value, onChange, placeholder, error, glass, color, characterLimit }) => {
  const {
    focused,
    setFocused,
    characterCount,
    activeFormats,
    contentRef,
    handleInput,
    handleFormat,
    updateActiveFormats } = useRichEditorState({ value, onChange });

  return (
    <Box sx={{ position: 'relative' }}>
      <EditorToolbar copy={copy} glass={glass} activeFormats={activeFormats} onCommand={handleFormat} />

      <ContentEditableDiv
        ref={contentRef}
        contentEditable
        data-placeholder={placeholder}
        error={error}
        focused={focused}
        glass={glass}
        customColor={color}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onInput={handleInput}
        onKeyUp={updateActiveFormats}
        onMouseUp={updateActiveFormats}
        role="textbox"
        aria-multiline="true"
        aria-label={placeholder || (copy.editorLabel ?? EN_US_RICH_EDITOR_TOOLBAR_COPY.editorLabel)}
      />

      {characterLimit && (
        <CharacterCount limit={characterLimit} count={characterCount}>
          {characterCount}
          {characterLimit ? `/${characterLimit}` : ''}
        </CharacterCount>
      )}
    </Box>
  );
};
