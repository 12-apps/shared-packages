import Check from '@mui/icons-material/Check';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Box from '@mui/material/Box/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Tooltip from '@mui/material/Tooltip/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import React, { useState } from 'react';

import {
  BLOCK_BORDER_ALPHA,
  BLOCK_GROUND_ALPHA,
  BLOCK_SIZES,
  CHIP_BLUR,
  CHIP_BORDER_ALPHA,
  CHIP_HOVER_PAPER_ALPHA_DARK,
  CHIP_PAPER_ALPHA_DARK,
  CODE_LINE_HEIGHT,
  COPIED_FLASH_MS,
  COPY_BUTTON_SIZE,
  COPY_ICON_SIZE,
  COPYABLE_PADDING_RIGHT,
  GUTTER_GAP_EM,
  GUTTER_MIN_WIDTH_EM,
  HIGHLIGHT_BORDER_ALPHA,
  HIGHLIGHT_RULE_WIDTH,
  HIGHLIGHT_WASH_ALPHA,
  INLINE_BORDER_ALPHA,
  INLINE_SIZES,
  INLINE_WASH_ALPHA,
  LANGUAGE_CLEARANCE,
  LANGUAGE_FONT_SIZE,
  LANGUAGE_FONT_WEIGHT,
  LANGUAGE_INK_ALPHA,
  LANGUAGE_PADDING,
  type CodeSize,
  type CodeStep,
} from './Code.metrics';
import type { CodeProps } from './Code.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnPageTheme, themeOnFill } from '../../../provider/PageTheme';
import { tintOf } from '../../../tokens/declared-role';
import { modeInk, neutralTones } from '../../../tokens/ink';
import { pageAround } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';
import { WEB_MONOSPACE_FONT_FAMILY } from '../../../tokens/theme';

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

/** What a block of code is laid on, one colour or the two ends of a wash; nothing for the inline word. */
const blockGround = (theme: Theme, variant: string): string[] | null => {
  const { palette } = theme;
  if (variant === 'highlight') return [palette.primary, palette.secondary].map((role) => alpha(tintOf(role), HIGHLIGHT_WASH_ALPHA));
  if (variant !== 'block') return null;
  const { inverseSurface, surface } = neutralTones(theme);
  return [alpha(palette.mode === 'dark' ? inverseSurface : surface, BLOCK_GROUND_ALPHA)];
};
/** The inks a block writes on that ground; the page's own off a surface that handed its inks down. */
const blockInks = (theme: Theme, variant: string): Theme => {
  const fills = blockGround(theme, variant);
  return fills && pageAround(theme) ? themeOnFill(theme, { fills }) : theme;
};

/** A block's words: the night's own ink on its dark ground, else the page's text there. */
const blockWords = (theme: Theme): string => (theme.palette.mode === 'dark' ? modeInk(theme) : blockInks(theme, 'block').palette.text.primary);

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
      backgroundColor: alpha(tintOf(theme.palette.primary), INLINE_WASH_ALPHA),
      color: theme.palette.mode === 'dark' ? theme.palette.primary.main : theme.palette.primary.dark,
      border: `1px solid ${alpha(theme.palette.primary.main, INLINE_BORDER_ALPHA)}`,
      ...sizeMap[customSize as keyof typeof sizeMap],
    },
    block: {
      ...baseStyles,
      display: 'block',
      backgroundColor: blockGround(theme, 'block')?.[0],
      color: blockWords(theme),
      border: `1px solid ${alpha(theme.palette.divider, BLOCK_BORDER_ALPHA)}`,
      overflow: 'auto',
      whiteSpace: 'pre' as const,
      ...blockSizeMap[customSize as keyof typeof blockSizeMap],
      ...(copyable && copyableRoom(theme, blockSizeMap[customSize as keyof typeof blockSizeMap].padding)),
    },
    highlight: {
      ...baseStyles,
      display: 'block',
      background: `linear-gradient(135deg, ${blockGround(theme, 'highlight')?.join(', ')})`,
      color: blockInks(theme, 'highlight').palette.text.primary,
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

/** The paper of the badge and of the copy button: at night it lets the block show through. */
const chipPaper = ({ palette }: Theme): string => (palette.mode === 'dark' ? alpha(palette.background.paper, CHIP_PAPER_ALPHA_DARK) : palette.background.paper);

const CopyButton = styled(IconButton)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  right: theme.spacing(1),
  width: rem(theme, COPY_BUTTON_SIZE),
  height: rem(theme, COPY_BUTTON_SIZE),
  backgroundColor: chipPaper(theme),
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, CHIP_BLUR)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, CHIP_BORDER_ALPHA)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
  '&:hover': {
    backgroundColor:
      theme.palette.mode === 'dark'
        ? alpha(theme.palette.background.paper, CHIP_HOVER_PAPER_ALPHA_DARK)
        : neutralTones(theme).surface,
    transform: 'scale(1.05)',
  },
  '& .MuiSvgIcon-root': {
    fontSize: rem(theme, COPY_ICON_SIZE),
  },
}));

const LanguageLabel = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: theme.spacing(1),
  left: theme.spacing(2),
  fontSize: rem(theme, LANGUAGE_FONT_SIZE),
  fontWeight: LANGUAGE_FONT_WEIGHT,
  color: alpha(theme.palette.text.primary, LANGUAGE_INK_ALPHA),
  backgroundColor: chipPaper(theme),
  padding: rems(theme, ...LANGUAGE_PADDING),
  borderRadius: theme.shape.borderRadius / 2,
  backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, CHIP_BLUR)})` : 'none',
  border: `1px solid ${alpha(theme.palette.divider, CHIP_BORDER_ALPHA)}`,
  boxShadow: theme.palette.mode === 'light' ? theme.shadows[1] : 'none',
}));

// The line number beside each line: three digits wide at least, one em from the
// code, in `text.secondary` (an opacity on the code's ink fell under 4.5:1).
const GutterNumber = styled('span')(({ theme }) => ({
  display: 'inline-block',
  minWidth: `${GUTTER_MIN_WIDTH_EM}em`,
  color: theme.palette.text.secondary,
  userSelect: 'none',
  marginRight: `${GUTTER_GAP_EM}em`,
  textAlign: 'right',
}));

// Renders each source line beside a gutter number. Keys combine the line number
// with a slice of the content and its length, so editing one line in place does
// not reshuffle the keys of the lines around it.
const renderNumberedLines = (source: string) =>
  source.split('\n').map((line, index) => {
    const stableKey = `line-${index + 1}-${line.slice(0, 10).replace(/\s+/g, '')}-${line.length}`;

    return (
      <div key={stableKey} style={{ display: 'flex' }}>
        <GutterNumber>{index + 1}</GutterNumber>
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
      window.setTimeout(() => setCopied(false), COPIED_FLASH_MS);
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

/** The code itself, which reads on what its block is laid on. */
const CodeWords = ({ variant, children }: Pick<CodeProps, 'children'> & { variant: string }): React.JSX.Element => {
  const fills = blockGround(useTheme(), variant);
  return (
    <OnPageTheme paper={false} fill={fills && { fills }}>
      <StyledCode>{children}</StyledCode>
    </OnPageTheme>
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
      ...others
    },
    ref,
  ) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    const { isBlock, showCopy, showLanguage } = resolveCodeFlags(variant, copyable, language);
    const theme = useTheme();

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
        data-testid={testId}
        component={variant === 'inline' ? 'span' : 'div'}
        customVariant={variant}
        customSize={size}
        copyable={showCopy}
        labelled={showLanguage}
        {...props}
      >
        {showLanguage && <OnPageTheme paper={false} fill={chipPaper(theme)}><LanguageLabel>{language}</LanguageLabel></OnPageTheme>}

        <CodeWords variant={variant}>{processedChildren}</CodeWords>

        <OnPageTheme paper={false} fill={chipPaper(theme)}>
          {showCopy && <CodeCopyButton source={children} copyLabel={copyLabel} copiedLabel={copiedLabel} />}
        </OnPageTheme>
      </StyledCodeContainer>
    );
  },
);

Code.displayName = 'Code';