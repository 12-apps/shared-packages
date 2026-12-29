import CodeIcon from '@mui/icons-material/Code';
import CopyIcon from '@mui/icons-material/ContentCopy';
import ExitFullscreenIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import WrapIcon from '@mui/icons-material/WrapText';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Stack from '@mui/material/Stack/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { actionInk, badgeGround, badgeInk, captionInk, pressedActionInk, toolbarGround } from './CodeEditor.inks';
import type { CodeEditorCopy } from '../../../copy';
import { rem, sxRem } from '../../../tokens/relative';

// Each button repeated the same conditional test id; this is that ternary once.
const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    dataTestId ? `${dataTestId}-${suffix}` : `code-editor-${suffix}`;

const Toolbar = styled(Box)(({ theme }) => ({
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  // In a narrow frame the actions take a line of their own; the frame clips what passes its edge.
  flexWrap: 'wrap',
  rowGap: theme.spacing(1),
  padding: theme.spacing(1, 2),
  borderBottom: `1px solid ${alpha(theme.palette.divider, 0.12)}`,
  background: toolbarGround(theme),
}));

const LanguageBadge = styled(Box)(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.spacing(0.5),
  padding: theme.spacing(0.5, 1),
  borderRadius: theme.shape.borderRadius,
  background: badgeGround(theme),
  color: badgeInk(theme),
  fontSize: rem(theme, 12),
  fontWeight: 600,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
}));

/** The glyph's ink is held on the toolbar (FUT-8230); MUI's `color` still gives the hover its hue. */
const ToolButton = styled(IconButton)(({ theme, color }) => {
  const tone = color === 'primary' || color === 'success' ? color : 'default';
  return {
    color: actionInk(theme, tone),
    // Over the ripple, which would otherwise be laid on the glyph and wash it back.
    '& svg': { position: 'relative', zIndex: 1 },
    '&:active svg, &.Mui-focusVisible svg': { color: pressedActionInk(theme, tone) },
  };
});

const EditorActions: React.FC<{
  copy: CodeEditorCopy;
  readOnly: boolean;
  isWrapped: boolean;
  isCopied: boolean;
  isFullscreen: boolean;
  dataTestId?: string;
  onFormat: () => void;
  onCopy: () => void;
  onWrapToggle: () => void;
  onFullscreenToggle: () => void;
}> = ({
  copy,
  readOnly,
  isWrapped,
  isCopied,
  isFullscreen,
  dataTestId,
  onFormat,
  onCopy,
  onWrapToggle,
  onFullscreenToggle,
}) => {
  const testId = makeTestId(dataTestId);

  return (
    <Stack direction="row" spacing={1} sx={{ marginInlineStart: 'auto' }}>
    {!readOnly && (
      <Tooltip title={copy.formatCode}>
        <ToolButton
          size="small"
          onClick={onFormat}
          data-testid={testId('format-btn')}
        >
          <CodeIcon fontSize="small" />
        </ToolButton>
      </Tooltip>
    )}

    <Tooltip title={isWrapped ? copy.disableWrap : copy.enableWrap}>
      <ToolButton
        size="small"
        onClick={onWrapToggle}
        color={isWrapped ? 'primary' : 'default'}
        data-testid={testId('wrap-btn')}
      >
        <WrapIcon fontSize="small" />
      </ToolButton>
    </Tooltip>

    <Tooltip title={isCopied ? copy.copied : copy.copyToClipboard}>
      <ToolButton
        size="small"
        onClick={onCopy}
        color={isCopied ? 'success' : 'default'}
        data-testid={testId('copy-btn')}
      >
        <CopyIcon fontSize="small" />
      </ToolButton>
    </Tooltip>

    <Tooltip title={isFullscreen ? copy.exitFullscreen : copy.enterFullscreen}>
      <ToolButton
        size="small"
        onClick={onFullscreenToggle}
        data-testid={testId('fullscreen-btn')}
      >
        {isFullscreen ? (
          <ExitFullscreenIcon fontSize="small" />
        ) : (
          <FullscreenIcon fontSize="small" />
        )}
      </ToolButton>
      </Tooltip>
    </Stack>
  );
};

// Language badge, read-only marker and the four action buttons.
export const EditorToolbar: React.FC<{
  copy: CodeEditorCopy;
  language: string;
  readOnly: boolean;
  isWrapped: boolean;
  isCopied: boolean;
  isFullscreen: boolean;
  dataTestId?: string;
  onFormat: () => void;
  onCopy: () => void;
  onWrapToggle: () => void;
  onFullscreenToggle: () => void;
}> = ({
  copy,
  language,
  readOnly,
  isWrapped,
  isCopied,
  isFullscreen,
  dataTestId,
  onFormat,
  onCopy,
  onWrapToggle,
  onFullscreenToggle,
}) => {
  const testId = makeTestId(dataTestId);
  const theme = useTheme();

  return (
  <Toolbar data-testid={testId('toolbar')}>
    {/* Its smallest width decides whether the two sides share a line, so the caption breaks before the actions move. */}
    <Stack direction="row" spacing={2} alignItems="center" sx={{ width: 'min-content', flexGrow: 1 }}>
      <LanguageBadge data-testid={testId('language-badge')}>
        <CodeIcon sx={{ fontSize: sxRem(14) }} />
        {language}
      </LanguageBadge>
      {readOnly && (
        <Typography variant="caption" color={captionInk(theme)}>
          {copy.readOnly}
        </Typography>
      )}
    </Stack>

    <EditorActions
      copy={copy}
      readOnly={readOnly}
      isWrapped={isWrapped}
      isCopied={isCopied}
      isFullscreen={isFullscreen}
      dataTestId={dataTestId}
      onFormat={onFormat}
      onCopy={onCopy}
      onWrapToggle={onWrapToggle}
      onFullscreenToggle={onFullscreenToggle}
    />
  </Toolbar>
  );
};
