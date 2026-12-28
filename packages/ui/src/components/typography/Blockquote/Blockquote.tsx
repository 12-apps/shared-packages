import FormatQuote from '@mui/icons-material/FormatQuote';
import type { Theme } from '@mui/material/styles/index.js';
import Box from '@mui/material/Box/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  AUTHOR_FONT_SIZE,
  AUTHOR_FONT_WEIGHT,
  AUTHOR_OPACITY,
  BLOCKQUOTE_FONT_SIZE,
  BLOCKQUOTE_LINE_HEIGHT,
  BORDERED_BORDER_ALPHA,
  BORDERED_BORDER_WIDTH,
  BORDERED_RING_OUTSET,
  BORDERED_RING_WIDTH,
  BORDERED_WASH_ALPHA,
  CARD_RADIUS_MULTIPLE,
  CITATION_BLUR,
  CITATION_BORDER_ALPHA,
  CITATION_CANVAS_ALPHA_LIGHT,
  CITATION_ELEVATION_DARK,
  CITATION_PAPER_ALPHA_DARK,
  DEFAULT_RULE_WIDTH,
  DEFAULT_WASH_ALPHA,
  QUOTE_MARK_OPACITY,
  QUOTE_MARK_SIZE,
  SOURCE_FONT_SIZE,
} from './Blockquote.metrics';
import type { BlockquoteProps } from './Blockquote.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { OnPageTheme, themeOnFill } from '../../../provider/PageTheme';
import { tintOf } from '../../../tokens/declared-role';
import { absoluteInk, controlNeutral, neutralTones } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import { roleRun } from '../../../tokens/role-run';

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

/** What a `citation` is laid on, and nothing for a variant that only tints what is behind it. */
const citationGround = (theme: Theme, variant: string): string | null => {
  if (variant !== 'citation') return null;
  return theme.palette.mode === 'dark'
    ? alpha(theme.palette.background.paper, CITATION_PAPER_ALPHA_DARK)
    : alpha(neutralTones(theme).canvas, CITATION_CANVAS_ALPHA_LIGHT);
};

const StyledBlockquote = styled('blockquote', {
  shouldForwardProp: (prop) => !['customVariant', 'customColor'].includes(prop as string),
})<{
  customVariant?: string;
  customColor?: string;
}>(({ theme, customVariant = 'default', customColor = 'neutral' }) => {
  const colorPalette = getColorFromTheme(theme, customColor);

  const baseStyles = {
    margin: '1.5em 0',
    padding: 0,
    position: 'relative' as const,
    fontFamily: theme.typography.body1.fontFamily,
    fontSize: rem(theme, BLOCKQUOTE_FONT_SIZE),
    lineHeight: BLOCKQUOTE_LINE_HEIGHT,
    fontStyle: 'italic',
    color: theme.palette.text.primary,
  };

  // Return styles based on variant
  if (customVariant === 'bordered') {
    return {
      ...baseStyles,
      padding: theme.spacing(3),
      border: `${rem(theme, BORDERED_BORDER_WIDTH)} solid ${alpha(colorPalette.main, BORDERED_BORDER_ALPHA)}`,
      borderRadius: theme.shape.borderRadius * CARD_RADIUS_MULTIPLE,
      backgroundColor: alpha(tintOf(colorPalette), BORDERED_WASH_ALPHA),
      '&::before': {
        content: '""',
        position: 'absolute',
        top: rem(theme, -BORDERED_RING_OUTSET),
        left: rem(theme, -BORDERED_RING_OUTSET),
        right: rem(theme, -BORDERED_RING_OUTSET),
        bottom: rem(theme, -BORDERED_RING_OUTSET),
        background: `linear-gradient(135deg, ${roleRun(theme, colorPalette, ['main', 'light']).join(', ')})`,
        borderRadius: theme.shape.borderRadius * CARD_RADIUS_MULTIPLE,
        padding: rem(theme, BORDERED_RING_WIDTH),
        WebkitMask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
        WebkitMaskComposite: 'exclude',
        mask: `linear-gradient(${absoluteInk(theme).white} 0 0) content-box, linear-gradient(${absoluteInk(theme).white} 0 0)`,
        maskComposite: 'exclude',
      },
    };
  }

  const ground = citationGround(theme, customVariant);
  if (ground) {
    return {
      ...baseStyles,
      color: themeOnFill(theme, { fills: [ground] }).palette.text.primary,
      padding: theme.spacing(2, 3),
      backgroundColor: ground,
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
    backgroundColor: alpha(tintOf(colorPalette), DEFAULT_WASH_ALPHA),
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

const AuthorName = styled(Typography)(({ theme }) => ({
  fontWeight: AUTHOR_FONT_WEIGHT,
  fontSize: rem(theme, AUTHOR_FONT_SIZE),
  marginBottom: theme.spacing(0.5),
  opacity: AUTHOR_OPACITY,
}));

const SourceName = styled(Typography)(({ theme }) => ({
  fontSize: rem(theme, SOURCE_FONT_SIZE),
  // The theme's secondary ink, not an opacity on the quote's: 0.7 inside the
  // citation's old 0.8 measured 3.77:1 at 12px.
  color: theme.palette.text.secondary,
}));

export const Blockquote = React.forwardRef<globalThis.HTMLQuoteElement, BlockquoteProps>(
  ({ variant = 'default', author, source, color = 'neutral', children, ...others }, ref) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    const theme = useTheme();
    const showCitation = author || source;
    const showIcon = variant === 'bordered' || variant === 'citation';

    return (
      <StyledBlockquote ref={ref} data-testid={testId} customVariant={variant} customColor={color} {...props}>
        <OnPageTheme paper={false} fill={citationGround(theme, variant)}>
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
              {author && <AuthorName>— {author}</AuthorName>}
              {source && <SourceName>{source}</SourceName>}
            </CitationContainer>
          )}
        </OnPageTheme>
      </StyledBlockquote>
    );
  },
);

Blockquote.displayName = 'Blockquote';