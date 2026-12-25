'use client';

import Box from '@mui/material/Box/index.js';
import { decomposeColor, getContrastRatio, useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { blend } from '../../../tokens/color';
import { rem } from '../../../tokens/relative';

import { brandGradient, initialsOf } from './AppHeader.colors';
import { commaHsl, highlightWith, seenOver } from './AppHeader.colors.core';
import { INITIALS_RATIO, INITIALS_TRACKING_EM, MARK_PX } from './AppHeader.metrics';
import type { AppHeaderBrandProps } from './AppHeader.types';

/**
 * The ink of the initials: the one that reads on the seed. A seed with an alpha
 * is not the colour behind them, though: they sit in the middle of its gradient,
 * half the seed over the paper and half its opaque highlight (CSS mixes the two
 * stops premultiplied). Where that ink falls under the theme's contrast
 * threshold there, the one that reads on the middle takes its place.
 */
function initialsInk({ palette }: Theme, seed: string): string {
  const color = commaHsl(seed);
  const ink = palette.getContrastText(color);
  const seen = seenOver(palette.background.paper, color, decomposeColor);
  if (seen === color) return ink;
  const middle = blend(seen, highlightWith(color, decomposeColor), 0.5);
  return getContrastRatio(ink, middle) < palette.contrastThreshold ? palette.getContrastText(middle) : ink;
}

/** The mark's box, lifted out of the component to keep it inside the complexity bar. */
function markSx(
  theme: Theme,
  { edge, round, showLogo, seed }: { edge: number; round: boolean; showLogo: boolean; seed: string },
): Record<string, unknown> {
  return {
    width: rem(theme, edge),
    height: rem(theme, edge),
    flex: '0 0 auto',
    overflow: 'hidden',
    borderRadius: round ? '50%' : '30%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    // Only the initials need the gradient; a logo covers it entirely, and
    // painting it underneath would show at the corners of a transparent PNG.
    backgroundImage: showLogo ? 'none' : brandGradient(seed),
    backgroundColor: showLogo ? theme.palette.action.hover : 'transparent',
    color: initialsInk(theme, seed),
    fontSize: rem(theme, Math.round(edge * INITIALS_RATIO)),
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: `${INITIALS_TRACKING_EM}em`,
    userSelect: 'none',
  };
}

/**
 * The mark that opens the header: the logo when there is one, the name's
 * initials on a gradient derived from the brand colour when there is not.
 *
 * Both branches occupy the SAME box, so a header does not resize when a logo
 * arrives — or when one fails to load and the initials take over, which is the
 * case a plain `<img>` renders as a torn-page glyph beside the store's name.
 */
export const AppHeaderBrand: React.FC<AppHeaderBrandProps> = ({
  name,
  logoUrl,
  seedColor,
  size = 'md',
  shape = 'rounded',
  className,
  dataTestId = 'app-header-brand',
}) => {
  const theme = useTheme();
  const [broken, setBroken] = React.useState(false);
  // Keyed on the URL so a store that swaps its logo gets a fresh attempt rather
  // than inheriting the previous one's failure.
  React.useEffect(() => setBroken(false), [logoUrl]);

  const edge = MARK_PX[size];
  const seed = seedColor || theme.palette.primary.main;
  const showLogo = Boolean(logoUrl) && !broken;

  return (
    <Box
      className={className}
      data-testid={dataTestId}
      // `role="img"` + the name: the initials are a picture of the brand, not
      // two letters a screen reader should spell out.
      role="img"
      aria-label={name}
      sx={markSx(theme, { edge, round: shape === 'circle', showLogo, seed })}
    >
      {showLogo ? (
        <Box
          component="img"
          src={logoUrl ?? undefined}
          alt=""
          onError={() => setBroken(true)}
          data-testid={`${dataTestId}-logo`}
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <Box component="span" aria-hidden data-testid={`${dataTestId}-initials`}>
          {initialsOf(name)}
        </Box>
      )}
    </Box>
  );
};

AppHeaderBrand.displayName = 'AppHeaderBrand';

export default AppHeaderBrand;
