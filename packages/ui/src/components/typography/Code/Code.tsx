import Check from '@mui/icons-material/Check';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import React, { useState } from 'react';

import type { CodeProps } from './Code.types';
import { tintOf } from '../../../tokens/hover-fill';
import { modeInk, neutralTones } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';

/**
 * The badge's inset, its own height (12px type at the block's 1.5 line height,
 * 2px padding and a 1px border, each twice) and a gap of the same inset again.
 */
const languageClearance = (theme: Theme): string =>
  `calc(${theme.spacing(2)} + ${rem(theme, 12 * 1.5 + 4 + 2)})`;

const StyledCodeContainer = styled(Box, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'customSize', 'copyable', 'labelled'].includes(prop as string),
})<{
  customVariant?: string;
  customSize?: string;
  copyable?: boolean;
  /** A language badge sits in the top-left corner. */
  labelled?: boolean;
  component?: React.ElementType;
}>(({ theme, customVariant = 'inline', customSize = 'md', copyable, labelled }) => {
  // Size mapping
  const sizeMap = {
    xs: { fontSize: rem(theme, 12), padding: rems(theme, 2, 4) },
    sm: { fontSize: rem(theme, 13), padding: rems(theme, 3, 6) },
    md: { fontSize: rem(theme, 14), padding: rems(theme, 4, 8) },
    lg: { fontSize: rem(theme, 16), padding: rems(theme, 6, 12) },
  };

  const blockSizeMap = {
    xs: { fontSize: rem(theme, 12), padding: rems(theme, 8, 12) },
    sm: { fontSize: rem(theme, 13), padding: rems(theme, 12, 16) },
    md: { fontSize: rem(theme, 14), padding: rems(theme, 16, 20) },
    lg: { fontSize: rem(theme, 16), padding: rems(theme, 20, 24) },
  };

  const baseStyles = {
    fontFamily: 'Monaco, Menlo, "Ubuntu Mono", "Courier New", monospace',
    lineHeight: 1.5,
    borderRadius: theme.shape.borderRadius,
    transition: 'all 0.2s ease',
    position: 'relative' as const,
  };

  // Variant-specific styles
  const variantStyles = {
    inline: {
      ...baseStyles,
      display: 'inline',
      backgroundColor: alpha(tintOf(theme.palette.primary), 0.08),
      color: theme.palette.primary.main,
      border: `1px solid ${alpha(theme.palette.primary.main, 0.12)}`,
      ...sizeMap[customSize as keyof typeof sizeMap],
    },
    block: {
      ...baseStyles,
      display: 'block',
      backgroundColor:
        theme.palette.mode === 'dark'
          ? alpha(neutralTones(theme).inverseSurface, 0.95)
          : alpha(neutralTones(theme).surface, 0.95),
      color:
        theme.palette.mode === 'dark' ? modeInk(theme) : theme.palette.text.primary,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
      overflow: 'auto',
      whiteSpace: 'pre' as const,
      ...blockSizeMap[customSize as keyof typeof blockSizeMap],
      ...(copyable && {
        paddingTop: blockSizeMap[customSize as keyof typeof blockSizeMap].padding.split(' ')[0],
        paddingRight: rem(theme, 60),
      }),
    },
    highlight: {
      ...baseStyles,
      display: 'block',
      background: `linear-gradient(135deg, ${alpha(tintOf(theme.palette.primary), 0.1)} 0%, ${alpha(tintOf(theme.palette.secondary), 0.1)} 100%)`,
      color: theme.palette.text.primary,
      border: `1px solid ${alpha(theme.palette.primary.main, 0.2)}`,
      borderLeft: `${rem(theme, 4)} solid ${theme.palette.primary.main}`,
      overflow: 'auto',
      whiteSpace: 'pre' as const,
      ...blockSizeMap[customSize as keyof typeof blockSizeMap],
      ...(copyable && {
        paddingTop: blockSizeMap[customSize as keyof typeof blockSizeMap].padding.split(' ')[0],
        paddingRight: rem(theme, 60),
      }),
    },
  };

  return {
    ...(variantStyles[customVariant as keyof typeof variantStyles] || variantStyles.inline),
    // The first line starts below the language badge rather than under it.
    ...(labelled && { paddingTop: languageClearance(theme) }),
  };
});

const StyledCode = styled('code')({
  margin: 0,
  padding: 0,
  backgroundColor: 'transparent',
  border: 'none',
  fontFamily: 'inherit',
  fontSize: 'inherit',
  lineHeight: 'inherit',
  color: 'inherit',
});

const CopyButton = styled(IconButton)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  right: theme.spacing(1),
  width: rem(theme, 32),
  height: rem(theme, 32),
  backgroundColor:
    theme.palette.mode === 'dark'
      ? alpha(theme.palette.background.paper, 0.8)
      : theme.palette.background.paper,
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, 8)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
  '&:hover': {
    backgroundColor:
      theme.palette.mode === 'dark'
        ? alpha(theme.palette.background.paper, 0.9)
        : neutralTones(theme).surface,
    transform: 'scale(1.05)',
  },
  '& .MuiSvgIcon-root': {
    fontSize: rem(theme, 16),
  },
}));

const LanguageLabel = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  left: theme.spacing(2),
  fontSize: rem(theme, 12),
  fontWeight: 500,
  color: alpha(theme.palette.text.primary, 0.6),
  backgroundColor:
    theme.palette.mode === 'dark'
      ? alpha(theme.palette.background.paper, 0.8)
      : theme.palette.background.paper,
  padding: rems(theme, 2, 8),
  borderRadius: theme.shape.borderRadius / 2,
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, 8)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
}));

// Renders each source line beside a gutter number. Keys combine the line number
// with a slice of the content and its length, so editing one line in place does
// not reshuffle the keys of the lines around it.
const renderNumberedLines = (source: string) =>
  source.split('\n').map((line, index) => {
    const stableKey = `line-${index + 1}-${line.slice(0, 10).replace(/\s+/g, '')}-${line.length}`;

    return (
      <div key={stableKey} style={{ display: 'flex' }}>
        <span
          style={{
            display: 'inline-block',
            minWidth: '3em',
            opacity: 0.5,
            userSelect: 'none',
            marginRight: '1em',
            textAlign: 'right',
          }}
        >
          {index + 1}
        </span>
        <span>{line}</span>
      </div>
    );
  });

// Only block-ish variants get a language label or a copy affordance.
const resolveCodeFlags = (
  variant: CodeProps['variant'],
  copyable: boolean,
  language: CodeProps['language'],
) => {
  const isBlock = variant === 'block' || variant === 'highlight';
  return {
    isBlock,
    showCopy: copyable && isBlock,
    showLanguage: Boolean(language) && isBlock,
  };
};

// Owns its own "just copied" flash. Keeping it here rather than inline in Code
// means the copied/not-copied branches do not count against the main render, and
// the flash re-renders only the button. Non-string children are still a no-op on
// click, exactly as before.
const CodeCopyButton: React.FC<{ source: React.ReactNode; copyLabel: string; copiedLabel: string }> = ({
  source,
  copyLabel,
  copiedLabel,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (typeof source !== 'string') return;
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Silently fail if clipboard access is denied
    }
  };

  return (
    <Tooltip title={copied ? copiedLabel : copyLabel}>
      <CopyButton onClick={handleCopy} size="small" color={copied ? 'success' : 'default'}>
        {copied ? <Check /> : <ContentCopy />}
      </CopyButton>
    </Tooltip>
  );
};

export const Code = React.forwardRef<HTMLElement, CodeProps>(
  (
    {
      variant = 'inline',
      language,
      copyable = false,
      copyLabel = EN_US_UI_LABELS.code.copy,
      copiedLabel = EN_US_UI_LABELS.code.copied,
      lineNumbers = false,
      size = 'md',
      children,
      ...props
    },
    ref,
  ) => {
    const { isBlock, showCopy, showLanguage } = resolveCodeFlags(variant, copyable, language);

    // Process children for line numbers if needed
    const processedChildren = React.useMemo(() => {
      if (!lineNumbers || !isBlock || typeof children !== 'string') {
        return children;
      }

      return renderNumberedLines(children);
    }, [children, lineNumbers, isBlock]);

    return (
      <StyledCodeContainer
        ref={ref}
        component={variant === 'inline' ? 'span' : 'div'}
        customVariant={variant}
        customSize={size}
        copyable={showCopy}
        labelled={showLanguage}
        {...props}
      >
        {showLanguage && <LanguageLabel>{language}</LanguageLabel>}

        <StyledCode>{processedChildren}</StyledCode>

        {showCopy && <CodeCopyButton source={children} copyLabel={copyLabel} copiedLabel={copiedLabel} />}
      </StyledCodeContainer>
    );
  },
);

Code.displayName = 'Code';