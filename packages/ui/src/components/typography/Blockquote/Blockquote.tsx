import FormatQuote from '@mui/icons-material/FormatQuote';
import type { Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import React from 'react';

import { quoteGround, quoteInks } from './Blockquote.inks';
import {
  AUTHOR_FONT_SIZE,
  AUTHOR_FONT_WEIGHT,
  BLOCKQUOTE_FONT_SIZE,
  BLOCKQUOTE_LINE_HEIGHT,
  BORDERED_BORDER_ALPHA,
  BORDERED_BORDER_WIDTH,
  BORDERED_RING_OUTSET,
  BORDERED_RING_WIDTH,
  CARD_RADIUS_MULTIPLE,
  CITATION_BLUR,
  CITATION_BORDER_ALPHA,
  CITATION_ELEVATION_DARK,
  DEFAULT_RULE_WIDTH,
  QUOTE_MARK_OPACITY,
  QUOTE_MARK_SIZE,
  SOURCE_FONT_SIZE,
} from './Blockquote.metrics';
import type { BlockquoteProps } from './Blockquote.types';
import { asPage } from '../../../platform/as-page';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';

const getColorFromTheme = (theme: Theme, color: string) => {
  if (color === 'neutral') {
    const { main, light, dark } = controlNeutral(theme);
    return { main, light, dark };
  }

  const colorMap: Record<string, typeof theme.palette.primary> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return colorMap[color] || theme.palette.primary;
};

/** The quote a part belongs to: its inks are calculated on what that quote paints. */
interface QuoteLook {
  customVariant?: string;
  customColor?: string;
}

const lookOptions = { shouldForwardProp: (prop: PropertyKey) => !['customVariant', 'customColor'].includes(prop as string) };

const inksOf = (theme: Theme, { customVariant = 'default', customColor = 'neutral' }: QuoteLook) =>
  quoteInks(theme, customVariant, getColorFromTheme(theme, customColor).main);

const StyledBlockquote = styled('blockquote', lookOptions)<QuoteLook>(({ theme, customVariant = 'default', customColor = 'neutral' }) => {
  const colorPalette = getColorFromTheme(theme, customColor);

  const baseStyles = {
    margin: '1.5em 0',
    padding: 0,
    position: 'relative' as const,
    fontFamily: theme.typography.body1.fontFamily,
    fontSize: rem(theme, BLOCKQUOTE_FONT_SIZE),
    lineHeight: BLOCKQUOTE_LINE_HEIGHT,
    fontStyle: 'italic',
    color: inksOf(theme, { customVariant, customColor }).text,
    backgroundColor: quoteGround(theme, customVariant, colorPalette.main),
  };

  // Return styles based on variant
  if (customVariant === 'bordered') {
    return {
      ...baseStyles,
      padding: theme.spacing(3),
      border: `${rem(theme, BORDERED_BORDER_WIDTH)} solid ${alpha(colorPalette.main, BORDERED_BORDER_ALPHA)}`,
      borderRadius: theme.shape.borderRadius * CARD_RADIUS_MULTIPLE,
      '&::before': {
        content: '""',
        position: 'absolute',
        top: rem(theme, -BORDERED_RING_OUTSET),
        left: rem(theme, -BORDERED_RING_OUTSET),
        right: rem(theme, -BORDERED_RING_OUTSET),
        bottom: rem(theme, -BORDERED_RING_OUTSET),
        background: `linear-gradient(135deg, ${colorPalette.main}, ${colorPalette.light})`,
        borderRadius: theme.shape.borderRadius * CARD_RADIUS_MULTIPLE,
        padding: rem(theme, BORDERED_RING_WIDTH),
        WebkitMask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
        WebkitMaskComposite: 'exclude',
        mask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
        maskComposite: 'exclude',
      },
    };
  }

  if (customVariant === 'citation') {
    return {
      ...baseStyles,
      padding: theme.spacing(2, 3),
      backdropFilter: theme.palette.mode === 'dark' ? `blur(${rem(theme, CITATION_BLUR)})` : 'none',
      border: `1px solid ${alpha(theme.palette.divider, CITATION_BORDER_ALPHA)}`,
      borderRadius: theme.shape.borderRadius * CARD_RADIUS_MULTIPLE,
      boxShadow: theme.palette.mode === 'dark' ? theme.shadows[CITATION_ELEVATION_DARK] : 'none',
      textAlign: 'center' as const,
    };
  }

  // Default variant
  return {
    ...baseStyles,
    paddingLeft: theme.spacing(3),
    borderLeft: `${rem(theme, DEFAULT_RULE_WIDTH)} solid ${colorPalette.main}`,
    padding: theme.spacing(2, 3),
    borderRadius: theme.shape.borderRadius,
  };
});

const QuoteIcon = styled(FormatQuote)<{ customColor: string }>(({ theme, customColor }) => {
  const colorPalette = getColorFromTheme(theme, customColor);
  
  return {
    position: 'absolute',
    top: theme.spacing(1),
    left: theme.spacing(1),
    fontSize: rem(theme, QUOTE_MARK_SIZE),
    opacity: QUOTE_MARK_OPACITY,
    transform: 'rotate(180deg)',
    color: colorPalette.main,
  };
});

const CitationContainer = styled(Box)(({ theme }) => ({
  marginTop: theme.spacing(2),
  textAlign: 'right',
  fontStyle: 'normal',
}));

const AuthorName = styled(Typography, lookOptions)<QuoteLook>(({ theme, ...look }) => ({
  fontWeight: AUTHOR_FONT_WEIGHT,
  fontSize: rem(theme, AUTHOR_FONT_SIZE),
  marginBottom: theme.spacing(0.5),
  color: inksOf(theme, look).author,
}));

const SourceName = styled(Typography, lookOptions)<QuoteLook>(({ theme, ...look }) => ({
  fontSize: rem(theme, SOURCE_FONT_SIZE),
  color: inksOf(theme, look).source,
}));

const Quote = React.forwardRef<globalThis.HTMLQuoteElement, BlockquoteProps>(
  ({ variant = 'default', author, source, color = 'neutral', children, ...others }, ref) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    const showCitation = author || source;
    const showIcon = variant === 'bordered' || variant === 'citation';

    return (
      <StyledBlockquote ref={ref} data-testid={testId} customVariant={variant} customColor={color} {...props}>
        {showIcon && <QuoteIcon customColor={color} />}

        <Typography
          component="div"
          sx={{
            fontSize: 'inherit',
            lineHeight: 'inherit',
            fontStyle: 'inherit',
            color: 'inherit',
            margin: 0,
          }}
        >
          {children}
        </Typography>

        {showCitation && (
          <CitationContainer>
            {author && <AuthorName customVariant={variant} customColor={color}>— {author}</AuthorName>}
            {source && <SourceName customVariant={variant} customColor={color}>{source}</SourceName>}
          </CitationContainer>
        )}
      </StyledBlockquote>
    );
  },
);

Quote.displayName = 'Blockquote';

/** The `citation` is a near-opaque paper of its own: what the host writes in it reads the page's inks. The others are a wash. */
export const Blockquote = asPage(Quote, ({ variant }) => ({ off: variant !== 'citation' }));
