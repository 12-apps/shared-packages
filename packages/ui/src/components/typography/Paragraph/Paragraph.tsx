import type { CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';
import Typography from '@mui/material/Typography/index.js';
import { styled } from '@mui/material/styles/index.js';
import React from 'react';

import {
  LEAD_FONT_SIZE,
  LEAD_LETTER_SPACING_EM,
  LEAD_LINE_HEIGHT,
  PARAGRAPH_FONT_WEIGHT,
  PARAGRAPH_MARGIN_BOTTOM_EM,
  PARAGRAPH_SIZES,
  SMALL_FONT_SIZE,
  SMALL_LINE_HEIGHT,
} from './Paragraph.metrics';
import type { ParagraphProps } from './Paragraph.types';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { keepsWhole, useWordsAround } from '../../../platform/words-around';
import { inkFor, wordOf } from '../../../tokens/ink-for';
import { rem } from '../../../tokens/relative';
import type { UiTypeStep } from '../../../tokens/theme';
import { wordHere } from '../../../tokens/words-on-fill';

const getColorFromTheme = (theme: Theme, color: string) => {
  if (color === 'neutral') {
    return inkFor(theme, { ink: wordHere(theme, 'primary') });
  }

  const colorMap: Record<string, PaletteColor> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return inkFor(theme, colorMap[color] ? wordOf(colorMap[color]) : { ink: wordHere(theme, 'primary') });
};

// Derived from the shared metrics, not restated: the native `Paragraph` reads
// the same table, so the two renderers cannot disagree on a size.
// The table keeps the design px; the size is converted where it is read.
const sizeMap: Readonly<Record<string, UiTypeStep | undefined>> = PARAGRAPH_SIZES;

const sizeStyles = (theme: Theme, customSize: string): CSSObject => {
  const step = sizeMap[customSize];
  return step ? { fontSize: rem(theme, step.fontSize), lineHeight: step.lineHeight } : {};
};

// `lead` and `small` shrink or grow relative to the scale, but only at the
// default size — an explicit size wins.
const sizeOverride = (theme: Theme, customSize: string, atDefault: number): string | undefined => {
  const drawnAt = customSize === 'md' ? atDefault : sizeMap[customSize]?.fontSize;
  return drawnAt === undefined ? undefined : rem(theme, drawnAt);
};

const StyledParagraph = styled(Typography, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'customColor', 'customSize', 'wrapAnywhere', 'wholeWords'].includes(prop as string),
})<{
  customVariant?: string;
  customColor?: string;
  customSize?: string;
  wrapAnywhere?: boolean | 'break-word';
  wholeWords?: boolean;
}>(({ theme, customVariant = 'default', customColor = 'neutral', customSize = 'md', wrapAnywhere, wholeWords }) => {
  const textColor = getColorFromTheme(theme, customColor);

  const baseStyles: CSSObject = {
    fontFamily: theme.typography.body1.fontFamily,
    margin: `0 0 ${PARAGRAPH_MARGIN_BOTTOM_EM}em 0`,
    transition: 'all 0.2s ease',
    ...(wrapAnywhere && { overflowWrap: wrapAnywhere === true ? 'anywhere' : wrapAnywhere }),
    ...(wholeWords && { overflowWrap: 'normal' }),
    ...sizeStyles(theme, customSize),
  };

  // Variant-specific styles
  const variantStyles: Record<string, CSSObject> = {
    default: {
      ...baseStyles,
      color: textColor,
      fontWeight: PARAGRAPH_FONT_WEIGHT,
    },
    lead: {
      ...baseStyles,
      color: textColor,
      fontWeight: PARAGRAPH_FONT_WEIGHT,
      fontSize: sizeOverride(theme, customSize, LEAD_FONT_SIZE),
      lineHeight: LEAD_LINE_HEIGHT,
      letterSpacing: `${LEAD_LETTER_SPACING_EM}em`,
    },
    muted: {
      ...baseStyles,
      // The secondary ink, quieter as far as the theme's contrast allows.
      color: inkFor(theme, { ink: wordHere(theme, 'secondary'), quiet: true }),
      fontWeight: PARAGRAPH_FONT_WEIGHT,
    },
    small: {
      ...baseStyles,
      color: inkFor(theme, { ink: wordHere(theme, 'secondary') }),
      fontSize: sizeOverride(theme, customSize, SMALL_FONT_SIZE),
      fontWeight: PARAGRAPH_FONT_WEIGHT,
      lineHeight: SMALL_LINE_HEIGHT,
    },
  };

  return variantStyles[customVariant] || variantStyles.default;
});

export const Paragraph = React.forwardRef<globalThis.HTMLParagraphElement, ParagraphProps>(
  ({ variant = 'default', color = 'neutral', size = 'md', children, ...others }, ref) => {
    // `testID` and `dataTestId` are the shared contract's spellings; the DOM
    // wants `data-testid`, and must not see the other two as attributes.
    const testId = resolveTestId(others);
    const props = withoutTestIdProps(others);
    const wholeWords = keepsWhole(others.wrapAnywhere, useWordsAround());
    return (
      <StyledParagraph
        ref={ref}
        data-testid={testId}
        customVariant={variant}
        customColor={color}
        customSize={size}
        wholeWords={wholeWords}
        {...props}
      >
        {children}
      </StyledParagraph>
    );
  },
);

Paragraph.displayName = 'Paragraph';
