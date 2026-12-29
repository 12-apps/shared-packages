import Check from '@mui/icons-material/Check';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { asPage } from '../../../platform/as-page';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import React, { useState } from 'react';

import { blockGround, chipGround, chipHoverGround, codeInk, copyIconInk, gutterInk, highlightStops, inlineGround, languageInk } from './Code.inks';
import {
  BLOCK_BORDER_ALPHA,
  BLOCK_SIZES,
  CHIP_BLUR,
  CHIP_BORDER_ALPHA,
  CODE_LINE_HEIGHT,
  COPIED_FLASH_MS,
  COPY_BUTTON_SIZE,
  COPY_ICON_SIZE,
  COPYABLE_PADDING_RIGHT,
  GUTTER_GAP_EM,
  GUTTER_MIN_WIDTH_EM,
  HIGHLIGHT_BORDER_ALPHA,
  HIGHLIGHT_RULE_WIDTH,
  INLINE_BORDER_ALPHA,
  INLINE_SIZES,
  LANGUAGE_CLEARANCE,
  LANGUAGE_FONT_SIZE,
  LANGUAGE_FONT_WEIGHT,
  LANGUAGE_PADDING,
  type CodeSize,
  type CodeStep,
} from './Code.metrics';
import type { CodeProps } from './Code.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { rem, rems } from '../../../tokens/relative';
import { WEB_MONOSPACE_FONT_FAMILY } from '../../../tokens/type-tables';
import { copyText } from '../../utility/copyText/copyText';

/**
 * The badge's inset, its own height (12px type at the block's 1.5 line height,
 * 2px padding and a 1px border, each twice) and a gap of the same inset again.
 */
const languageClearance = (theme: Theme): string =>
  `calc(${theme.spacing(2)} + ${rem(theme, LANGUAGE_CLEARANCE)})`;

/** A size table in rem: `fontSize` and the `vertical horizontal` padding shorthand. */
const remSteps = (theme: Theme, table: Record<CodeSize, CodeStep>) =>
  Object.fromEntries(
    Object.entries(table).map(([size, step]) => [
      size,
      { fontSize: rem(theme, step.fontSize), padding: rems(theme, ...step.padding) },
    ]),
  ) as Record<CodeSize, { fontSize: string; padding: string }>;

/**
 * The room a copyable block keeps for its copy button, which sits 8px from the
 * top right corner. The block no longer scrolls; its `code` does, inside the
 * 60px right padding, so a long `pre` line scrolls left of the button instead
 * of running under it. The block is tall enough for the button and a spacing
 * unit above and below it.
 */
const copyableRoom = (theme: Theme, padding: string) => ({
  paddingTop: padding.split(' ')[0],
  paddingRight: rem(theme, COPYABLE_PADDING_RIGHT),
  boxSizing: 'border-box' as const,
  minHeight: `calc(${rem(theme, COPY_BUTTON_SIZE)} + ${theme.spacing(2)})`,
  overflow: 'visible',
  '& > code': { display: 'block', overflowX: 'auto' as const },
});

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
  const sizeMap = remSteps(theme, INLINE_SIZES);
  const blockSizeMap = remSteps(theme, BLOCK_SIZES);

  const baseStyles = {
    fontFamily: WEB_MONOSPACE_FONT_FAMILY,
    lineHeight: CODE_LINE_HEIGHT,
    borderRadius: theme.shape.borderRadius,
    transition: 'all 0.2s ease',
    position: 'relative' as const,
  };

  // Variant-specific styles
  const variantStyles = {
    inline: {
      ...baseStyles,
      display: 'inline',
      backgroundColor: inlineGround(theme),
      color: codeInk(theme, 'inline'),
      border: `1px solid ${alpha(theme.palette.primary.main, INLINE_BORDER_ALPHA)}`,
      ...sizeMap[customSize as keyof typeof sizeMap],
    },
    block: {
      ...baseStyles,
      display: 'block',
      backgroundColor: blockGround(theme),
      color: codeInk(theme, 'block'),
      border: `1px solid ${alpha(theme.palette.divider, BLOCK_BORDER_ALPHA)}`,
      overflow: 'auto',
      whiteSpace: 'pre' as const,
      ...blockSizeMap[customSize as keyof typeof blockSizeMap],
      ...(copyable && copyableRoom(theme, blockSizeMap[customSize as keyof typeof blockSizeMap].padding)),
    },
    highlight: {
      ...baseStyles,
      display: 'block',
      background: `linear-gradient(135deg, ${highlightStops(theme)[0]} 0%, ${highlightStops(theme)[1]} 100%)`,
      color: codeInk(theme, 'highlight'),
      border: `1px solid ${alpha(theme.palette.primary.main, HIGHLIGHT_BORDER_ALPHA)}`,
      borderLeft: `${rem(theme, HIGHLIGHT_RULE_WIDTH)} solid ${theme.palette.primary.main}`,
      overflow: 'auto',
      whiteSpace: 'pre' as const,
      ...blockSizeMap[customSize as keyof typeof blockSizeMap],
      ...(copyable && copyableRoom(theme, blockSizeMap[customSize as keyof typeof blockSizeMap].padding)),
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

/** The block a part sits on: its ink is calculated on what that block paints. */
interface OnBlock {
  customVariant: string;
}

const onBlock = { shouldForwardProp: (prop: PropertyKey) => prop !== 'customVariant' && prop !== 'copied' };

const CopyButton = styled(IconButton, onBlock)<OnBlock & { copied: boolean }>(({ theme, customVariant, copied }) => ({
  color: copyIconInk(theme, customVariant, copied),
  position: 'absolute',
  top: theme.spacing(1),
  right: theme.spacing(1),
  width: rem(theme, COPY_BUTTON_SIZE),
  height: rem(theme, COPY_BUTTON_SIZE),
  backgroundColor: chipGround(theme),
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, CHIP_BLUR)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, CHIP_BORDER_ALPHA)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
  '&:hover': {
    backgroundColor: chipHoverGround(theme),
    transform: 'scale(1.05)',
  },
  '& .MuiSvgIcon-root': {
    fontSize: rem(theme, COPY_ICON_SIZE),
  },
}));

const LanguageLabel = styled(Box, onBlock)<OnBlock>(({ theme, customVariant }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  left: theme.spacing(2),
  fontSize: rem(theme, LANGUAGE_FONT_SIZE),
  fontWeight: LANGUAGE_FONT_WEIGHT,
  color: languageInk(theme, customVariant),
  backgroundColor: chipGround(theme),
  padding: rems(theme, ...LANGUAGE_PADDING),
  borderRadius: theme.shape.borderRadius / 2,
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, CHIP_BLUR)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, CHIP_BORDER_ALPHA)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
}));

// The line number beside each line: three digits wide at least, one em from the
// code, in the muted ink held on the block.
const GutterNumber = styled('span', onBlock)<OnBlock>(({ theme, customVariant }) => ({
  display: 'inline-block',
  minWidth: `${GUTTER_MIN_WIDTH_EM}em`,
  color: gutterInk(theme, customVariant),
  userSelect: 'none',
  marginRight: `${GUTTER_GAP_EM}em`,
  textAlign: 'right',
}));

// Renders each source line beside a gutter number. Keys combine the line number
// with a slice of the content and its length, so editing one line in place does
// not reshuffle the keys of the lines around it.
const renderNumberedLines = (source: string, variant: string) =>
  source.split('\n').map((line, index) => {
    const stableKey = `line-${index + 1}-${line.slice(0, 10).replace(/\s+/g, '')}-${line.length}`;

    return (
      <div key={stableKey} style={{ display: 'flex' }}>
        <GutterNumber customVariant={variant}>{index + 1}</GutterNumber>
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
const CodeCopyButton: React.FC<{ variant: string; source: React.ReactNode; copyLabel: string; copiedLabel: string }> = ({
  variant,
  source,
  copyLabel,
  copiedLabel,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (typeof source !== 'string') return;
    try {
      if (!(await copyText(source))) return;
      setCopied(true);
      window.setTimeout(() => setCopied(false), COPIED_FLASH_MS);
    } catch {
      // Nothing was copied, so the button keeps saying "copy".
    }
  };

  return (
    <Tooltip title={copied ? copiedLabel : copyLabel}>
      <CopyButton onClick={handleCopy} size="small" customVariant={variant} copied={copied}>
        {copied ? <Check /> : <ContentCopy />}
      </CopyButton>
    </Tooltip>
  );
};

const Listing = React.forwardRef<HTMLElement, CodeProps>(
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
      ...others
    },
    ref,
  ) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    const { isBlock, showCopy, showLanguage } = resolveCodeFlags(variant, copyable, language);

    // Process children for line numbers if needed
    const processedChildren = React.useMemo(() => {
      if (!lineNumbers || !isBlock || typeof children !== 'string') {
        return children;
      }

      return renderNumberedLines(children, variant);
    }, [children, lineNumbers, isBlock, variant]);

    return (
      <StyledCodeContainer
        ref={ref}
        data-testid={testId}
        component={variant === 'inline' ? 'span' : 'div'}
        customVariant={variant}
        customSize={size}
        copyable={showCopy}
        labelled={showLanguage}
        {...props}
      >
        {showLanguage && <LanguageLabel customVariant={variant}>{language}</LanguageLabel>}

        <StyledCode>{processedChildren}</StyledCode>

        {showCopy && <CodeCopyButton variant={variant} source={children} copyLabel={copyLabel} copiedLabel={copiedLabel} />}
      </StyledCodeContainer>
    );
  },
);

Listing.displayName = 'Code';

/** A `block` paints a ground of its own; the washes of the other two let what lies around through. */
export const Code = asPage(Listing, ({ variant = 'inline' }) => ({ off: variant !== 'block' }));
