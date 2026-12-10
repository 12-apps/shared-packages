import type { RichTextEditorLabels } from '../../../copy/labels';
import Code from '@mui/icons-material/Code';
import FormatBold from '@mui/icons-material/FormatBold';
import FormatItalic from '@mui/icons-material/FormatItalic';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import FormatListNumbered from '@mui/icons-material/FormatListNumbered';
import FormatQuote from '@mui/icons-material/FormatQuote';
import FormatStrikethrough from '@mui/icons-material/FormatStrikethrough';
import FormatUnderlined from '@mui/icons-material/FormatUnderlined';
import Image from '@mui/icons-material/Image';
import Link from '@mui/icons-material/Link';
import Box from '@mui/material/Box/index.js';
import Divider from '@mui/material/Divider/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Toolbar from '@mui/material/Toolbar/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import type { FC, ReactElement } from 'react';
import React from 'react';

import { limitWordsOf } from './RichTextEditor.limit';
import type { ToolbarConfig } from './RichTextEditor.types';

import { rem, sxRem } from '../../../tokens/relative';

type ResolvedToolbar = Required<Omit<ToolbarConfig, 'customItems'>> &
  Pick<ToolbarConfig, 'customItems'>;

// The button groups, in render order. A separator is drawn between two groups
// only when both actually have something switched on.
const GROUPS: Array<Array<{ key: keyof ResolvedToolbar; icon: ReactElement; label: keyof RichTextEditorLabels; command: string; commandValue?: string }>> = [
  [
    { key: 'bold', icon: <FormatBold />, label: 'bold', command: 'bold' },
    { key: 'italic', icon: <FormatItalic />, label: 'italic', command: 'italic' },
    { key: 'underline', icon: <FormatUnderlined />, label: 'underline', command: 'underline' },
    {
      key: 'strikethrough',
      icon: <FormatStrikethrough />,
      label: 'strikethrough',
      command: 'strikethrough',
    },
  ],
  [
    {
      key: 'orderedList',
      icon: <FormatListNumbered />,
      label: 'numberedList',
      command: 'insertOrderedList',
    },
    {
      key: 'unorderedList',
      icon: <FormatListBulleted />,
      label: 'bulletedList',
      command: 'insertUnorderedList',
    },
  ],
  [
    { key: 'link', icon: <Link />, label: 'insertLink', command: 'createLink' },
    { key: 'image', icon: <Image />, label: 'insertImage', command: 'insertImage' },
    {
      key: 'codeBlock',
      icon: <Code />,
      label: 'codeBlock',
      command: 'formatBlock',
      commandValue: 'pre',
    },
    {
      key: 'quote',
      icon: <FormatQuote />,
      label: 'quote',
      command: 'formatBlock',
      commandValue: 'blockquote',
    },
  ],
];

// The buttons that switch a format on and off, and so are toggle buttons for
// assistive tech. The others are actions: pressing them again does not undo them.
const TOGGLE_KEYS = new Set(['bold', 'italic', 'underline', 'strikethrough', 'orderedList', 'unorderedList']);

// Link and image need a target before they can run.
const PROMPTS: Record<string, { message: 'linkPrompt' | 'imagePrompt'; initial?: string }> = {
  createLink: { message: 'linkPrompt', initial: 'https://' },
  insertImage: { message: 'imagePrompt' },
};

// A button is 40 px square when the editor is narrow, where a finger drives it
// (RESPONSIVE.md). The editor is the container, so the same toolbar in a wide
// card keeps its desktop size whatever the viewport. A switched-on format reads
// from the theme's selected state, never from colour alone: `aria-pressed`
// carries it too.
const buttonSx = (active: boolean) => (theme: Theme) => ({
  [`@container (max-width: ${rem(theme, theme.breakpoints.values.sm)})`]: {
    width: rem(theme, 40),
    height: rem(theme, 40),
  },
  ...(active && {
    color: theme.palette.primary.main,
    backgroundColor: alpha(theme.palette.primary.main, theme.palette.action.selectedOpacity),
  }),
});

// The limit words and the counter, one unbreakable group so the words always
// sit beside n/max. The words' width is held while they are not said, so the
// toolbar keeps its rows when they appear and the text below never jumps.
const LimitGroup: FC<{ maxLength: number; characterCount: number; limitReached: boolean; words: string }> = ({
  maxLength,
  characterCount,
  limitReached,
  words,
}) => (
  <Box
    data-testid="editor-limit-group"
    sx={{ display: 'flex', alignItems: 'center', gap: 1, ml: 'auto', mr: 1, whiteSpace: 'nowrap' }}
  >
    {limitReached ? (
      <Typography variant="caption" color="error" data-testid="editor-limit-reached">
        {words}
      </Typography>
    ) : (
      <Typography variant="caption" aria-hidden sx={{ visibility: 'hidden' }}>
        {words}
      </Typography>
    )}
    <Typography
      variant="caption"
      // Turns red in the last fifth of the allowance.
      color={characterCount > maxLength * 0.8 ? 'error' : 'text.secondary'}
      data-testid="editor-counter"
    >
      {characterCount}/{maxLength}
    </Typography>
  </Box>
);

const Separator: FC = () => <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />;

export interface RichTextEditorToolbarProps {
  config: ResolvedToolbar;
  disabled: boolean;
  readOnly: boolean;
  maxLength?: number;
  characterCount: number;
  /** An input past `maxLength` was refused and none accepted since. */
  limitReached?: boolean;
  activeFormats: ReadonlySet<string>;
  editorRef: React.RefObject<HTMLDivElement | null>;
  onFormat: (command: string, value?: string) => void;
  labels: RichTextEditorLabels;
}

const ToolbarGroups: FC<{
  config: ResolvedToolbar;
  disabled: boolean;
  readOnly: boolean;
  activeFormats: ReadonlySet<string>;
  onRun: (command: string, commandValue?: string) => void;
  labels: RichTextEditorLabels;
}> = ({ config, disabled, readOnly, activeFormats, onRun, labels }) => {
  const groupIsActive = (group: (typeof GROUPS)[number]) => group.some((item) => config[item.key]);

  return (
    <>
      {GROUPS.map((group, groupIndex) => (
        <React.Fragment key={group[0]?.key ?? groupIndex}>
          {groupIsActive(group) && GROUPS.slice(0, groupIndex).some(groupIsActive) && <Separator />}
          {group
            .filter((item) => config[item.key])
            .map((item) => (
              <Tooltip key={item.key} title={labels[item.label]}>
                <IconButton
                  size="small"
                  onClick={() => onRun(item.command, item.commandValue)}
                  disabled={disabled || readOnly}
                  aria-label={labels[item.label]}
                  aria-pressed={TOGGLE_KEYS.has(item.key) ? activeFormats.has(item.key) : undefined}
                  sx={buttonSx(TOGGLE_KEYS.has(item.key) && activeFormats.has(item.key))}
                  data-testid={`toolbar-${item.key}`}
                >
                  {item.icon}
                </IconButton>
              </Tooltip>
            ))}
        </React.Fragment>
      ))}
    </>
  );
};

// Stays at the top of the visible editor while a long body scrolls past, and
// stops where the editor ends (FUT-6451). Opaque so text under it does not show
// through.
const toolbarSx = {
  minHeight: sxRem(48),
  px: 1,
  position: 'sticky',
  top: 0,
  // Only has to beat the text under it: the editor shell isolates its layers.
  zIndex: 1,
  flexWrap: 'wrap',
  rowGap: 0.5,
  borderBottom: (theme: Theme) => `1px solid ${theme.palette.divider}`,
  backgroundColor: (theme: Theme) => theme.palette.background.paper,
} as const;

export const RichTextEditorToolbar: FC<RichTextEditorToolbarProps> = ({
  config,
  disabled,
  readOnly,
  maxLength,
  characterCount,
  limitReached,
  activeFormats,
  editorRef,
  onFormat,
  labels,
}) => {
  const run = (command: string, commandValue?: string) => {
    const prompt = PROMPTS[command];
    if (!prompt) {
      onFormat(command, commandValue);
      return;
    }

    const answer = window.prompt(labels[prompt.message], prompt.initial);
    if (answer) onFormat(command, answer);
  };
  // `{maxLength && …}` would render a bare `0` for a zero limit.
  const hasLimit = maxLength !== undefined && maxLength > 0;

  return (
    <Toolbar
      variant="dense"
      data-testid="editor-toolbar"
      sx={toolbarSx}
    >
      <ToolbarGroups
        config={config}
        disabled={disabled}
        readOnly={readOnly}
        activeFormats={activeFormats}
        onRun={run}
        labels={labels}
      />

      {config.customItems && config.customItems.length > 0 && (
        <>
          <Separator />
          {config.customItems.map((item) => (
            <Tooltip key={item.id} title={item.label}>
              <IconButton
                size="small"
                onClick={() => item.action(editorRef.current)}
                disabled={item.disabled || disabled || readOnly}
                aria-label={item.label}
                sx={buttonSx(false)}
                data-testid={`toolbar-custom-${item.id}`}
              >
                {item.icon}
              </IconButton>
            </Tooltip>
          ))}
        </>
      )}

      <Box sx={{ flexGrow: 1 }} />

      {hasLimit && (
        <LimitGroup
          maxLength={maxLength}
          characterCount={characterCount}
          limitReached={Boolean(limitReached)}
          words={limitWordsOf(labels)}
        />
      )}
    </Toolbar>
  );
};
