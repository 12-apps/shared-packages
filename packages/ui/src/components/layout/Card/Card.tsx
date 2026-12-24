import Box from '@mui/material/Box/index.js';
import MuiCard from '@mui/material/Card/index.js';
import MuiCardActions from '@mui/material/CardActions/index.js';
import MuiCardContent from '@mui/material/CardContent/index.js';
import MuiCardHeader from '@mui/material/CardHeader/index.js';
import MuiCardMedia from '@mui/material/CardMedia/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { CARD_ACCENT } from './Card.accent.metrics';
import type { CardAccent, CardAccentSide, CardSurface } from './Card.accent';
import { resolveCardProps } from './Card.helpers';
import {
  CARD_CONTENT_PADDING_UNITS,
  CARD_HEADER_CHILDREN_PADDING_UNITS,
  CARD_LOADING,
  CARD_MEDIA_HEIGHT,
} from './Card.metrics';
import { cardStyles, cardWashes, webGradient } from './Card.styles';
import { ReplaceTheme, themeOnFill, themeOnGrounds, usePageTheme } from '../../../provider/PageTheme';
import { pageAround, surfaceAround } from '../../../tokens/page-around';
import { onGrounds } from '../../../tokens/palette-role';
import { rem } from '../../../tokens/relative';
import { childTestId, resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import type {
  CardActionsProps,
  CardContentProps,
  CardHeaderProps,
  CardMediaProps,
  CardProps,
} from './Card.types';

/** How an accent card draws its colour, and whether its border is dashed. */
export interface CardAccentOptions {
  side?: CardAccentSide;
  dashed?: boolean;
}

/**
 * The accent card's look (`Card.accent.ts`), written over the variant's, as
 * `sx`: the divider hairline, the accent edge through the type scale, the
 * corner as a multiple of the host's base radius, the padding in spacing
 * units, the ground, and no Paper shadow or night overlay. It drops the
 * variant's hover whole, so no hover repaints or resizes the edge, lifts the
 * card or brings a shadow or ground back (FUT-7008 R2 B3).
 *
 * `side: 'all'` draws one ring in the accent's colour at
 * `CARD_ACCENT.ringWidth` instead of the hairline and the edge. `dashed`
 * dashes the hairline (in `text.secondary`, which reads at 3:1 where the
 * divider does not) and keeps the start edge solid, or dashes the ring.
 * With neither, the object is the one FUT-7008 wrote, key for key.
 */
export function accentCardSx(
  theme: Theme,
  accent: CardAccent,
  surface: CardSurface = 'paper',
  options: CardAccentOptions = {},
): SxProps<Theme> {
  const { side = 'start', dashed = false } = options;
  const colour = theme.palette[accent].main;
  const ground = {
    borderRadius: CARD_ACCENT.radiusFactor,
    py: CARD_ACCENT.paddingY,
    px: CARD_ACCENT.paddingX,
    bgcolor: surface === 'transparent' ? 'transparent' : 'background.paper',
    backgroundImage: 'none',
    boxShadow: 'none',
    overflow: 'visible',
    '&:hover': {},
  };
  if (side === 'all') {
    return {
      border: `${rem(theme, CARD_ACCENT.ringWidth)} ${dashed ? 'dashed' : 'solid'}`,
      borderColor: colour,
      ...ground,
    };
  }
  return {
    ...(dashed
      ? { border: `${rem(theme, CARD_ACCENT.borderWidth)} dashed`, borderColor: theme.palette.text.secondary }
      : { border: '1px solid', borderColor: theme.palette.divider }),
    borderLeftWidth: rem(theme, CARD_ACCENT.edgeWidth),
    borderLeftColor: colour,
    ...(dashed ? { borderLeftStyle: 'solid' } : null),
    ...ground,
  };
}

/**
 * A plain card's dashed border: the card's 1px border, dashed, in
 * `text.secondary`, over whatever the variant drew (a border or none).
 *
 * The variant's hover is kept (an interactive card still lifts), with the
 * border held dashed over it: the outlined hover would fade it to the divider
 * (1.3:1) and the glass hover's `border` shorthand would make it solid. An
 * interactive outlined card's primary hover border stays (4.5:1).
 */
export function dashedCardSx(theme: Theme, variantHover: Record<string, unknown> = {}): SxProps<Theme> {
  const edge = {
    borderWidth: rem(theme, CARD_ACCENT.borderWidth),
    borderStyle: 'dashed',
    borderColor: theme.palette.text.secondary,
  };
  const primaryHover = variantHover.borderColor === theme.palette.primary.main;
  return {
    ...edge,
    '&:hover': { ...variantHover, ...edge, ...(primaryHover ? { borderColor: theme.palette.primary.main } : null) },
  };
}

type CardLook = Record<string, unknown>;

interface CardAccentArgs extends CardAccentOptions {
  accent: CardAccent | undefined;
  surface: CardSurface | undefined;
}

/** The look the accent (or a plain dashed border) writes over the variant's. */
function overLook(theme: Theme, look: CardLook, { accent, surface, side, dashed }: CardAccentArgs): CardLook | null {
  if (accent) return accentCardSx(theme, accent, surface, { side, dashed }) as CardLook;
  return dashed ? (dashedCardSx(theme, (look['&:hover'] ?? {}) as CardLook) as CardLook) : null;
}

/**
 * The card's `sx`, one object as before the accent: the variant, the accent
 * look over it, then the caller's keys spread last, so a caller's key (its
 * `&:hover` included) replaces the library's whole (FUT-7008 R1 B1). A
 * function or array `sx` has no keys to spread, so it is written after.
 */
function cardSx(look: CardLook, theme: Theme, accentArgs: CardAccentArgs, sx: CardProps['sx']): SxProps<Theme> {
  const over = overLook(theme, look, accentArgs);
  const base = over ? { ...look, ...over } : look;
  if (sx === undefined || sx === null) return base as SxProps<Theme>;
  if (typeof sx === 'function') return [base, sx] as SxProps<Theme>;
  if (Array.isArray(sx)) return [base, ...sx] as SxProps<Theme>;
  return { ...base, ...(sx as CardLook) } as SxProps<Theme>;
}

interface Paint {
  variant: CardProps['variant'] & string;
  interactive: boolean;
  accent: CardAccent | undefined;
  surface: CardSurface | undefined;
}

/**
 * The theme of what is really behind a Card's children: a gradient's own stops, a see-through Card's wash over the
 * surface it stands on, that surface itself where the Card paints nothing, else the page.
 */
function themeWithin(around: Theme, { variant, interactive, accent, surface }: Paint): Theme {
  const page = pageAround(around) ?? around;
  if (variant === 'gradient' && !accent) {
    const { grounds, typed } = webGradient(page, interactive);
    return themeOnGrounds(page, grounds, typed);
  }
  if (!surfaceAround(around)) return page;
  if (accent) return surface === 'transparent' ? around : page;
  const fills = cardWashes(page, variant, interactive);
  return fills ? themeOnFill(around, { fills }) : page;
}

const useThemeWithin = ({ variant, interactive, accent, surface }: Paint): Theme => {
  const around = useTheme();
  return React.useMemo(() => themeWithin(around, { variant, interactive, accent, surface }), [around, variant, interactive, accent, surface]);
};

/** What a Card holds, under `theme`: the Card's root is a paper, and so already on the page. */
function CardContents({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  const root = useTheme();
  return theme === root ? <>{children}</> : <ReplaceTheme theme={theme}>{children}</ReplaceTheme>;
}

export const Card: React.FC<CardProps> = (rawProps) => {
  const {
    children,
    variant,
    interactive,
    glow,
    pulse,
    borderRadius,
    loading,
    onClick,
    onFocus,
    onBlur,
    sx,
    // These props are reserved for future implementation but need to be extracted
    // to prevent them from being passed to the underlying MuiCard
    expandable: _expandable,
    expanded: _expanded,
    onExpandToggle: _onExpandToggle,
    entranceAnimation: _entranceAnimation,
    animationDelay: _animationDelay,
    skeleton: _skeleton,
    hoverScale: _hoverScale,
    accent,
    accentSide,
    dashed,
    surface,
    as,
    ...restProps
  } = resolveCardProps(rawProps);

  const theme = usePageTheme();
  const within = useThemeWithin({ variant, interactive, accent, surface });
  // Every spelling of the test id the shared contract allows, mapped to the one
  // the DOM reads, and stripped from what is spread — `testID` is React
  // Native's name for it and is not a DOM attribute. The native `Card` does the
  // same in reverse.
  const ownTestId = resolveTestId(restProps, 'card');
  const props = withoutTestIdProps(restProps);

  // A loading card is inert: no handlers fire and pointer events are off, so a
  // half-rendered card cannot be clicked through.
  const idle = !loading;

  return (
    <MuiCard
      data-testid={ownTestId}
      onClick={idle ? onClick : undefined}
      onFocus={idle ? onFocus : undefined}
      onBlur={idle ? onBlur : undefined}
      sx={cardSx(
        {
          ...cardStyles(theme, { variant, interactive, glow, pulse, borderRadius }),
          position: 'relative',
          opacity: loading ? CARD_LOADING.opacity : 1,
          pointerEvents: loading ? 'none' : 'auto',
        },
        theme, { accent, surface, side: accentSide, dashed }, sx,
      )}
      component={as}
      {...props}
    >
      <CardContents theme={within}>
        {loading && (
          <Box
            sx={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: CARD_LOADING.spinnerZIndex,
            }}
          >
            <CircularProgress />
          </Box>
        )}
        {children}
      </CardContents>
    </MuiCard>
  );
};

export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  subtitle,
  action,
  avatar,
  children,
  ...others
}) => {
  const ownTestId = resolveTestId(others, 'card-header');
  const props = withoutTestIdProps(others);

  if (children) {
    return (
      <Box sx={{ p: CARD_HEADER_CHILDREN_PADDING_UNITS }} data-testid={ownTestId}>
        {children}
      </Box>
    );
  }

  return (
    <MuiCardHeader
      data-testid={ownTestId}
      avatar={avatar}
      action={action}
      title={title}
      subheader={subtitle}
      titleTypographyProps={{
        'data-testid': childTestId(others, 'title', 'card'),
      } as Record<string, unknown>}
      subheaderTypographyProps={{
        'data-testid': childTestId(others, 'subtitle', 'card'),
        // The muted ink, calculated on the stops of a gradient Card.
        sx: { color: (theme: Theme) => onGrounds(theme).palette.text.secondary },
      } as Record<string, unknown>}
      {...props}
    />
  );
};

export const CardContent: React.FC<CardContentProps> = ({ children, dense = false, ...others }) => (
    <MuiCardContent
      data-testid={resolveTestId(others, 'card-content')}
      sx={{
        padding: dense ? CARD_CONTENT_PADDING_UNITS.dense : CARD_CONTENT_PADDING_UNITS.normal,
        '&:last-child': {
          paddingBottom: dense ? CARD_CONTENT_PADDING_UNITS.dense : CARD_CONTENT_PADDING_UNITS.normal,
        },
      }}
      {...withoutTestIdProps(others)}
    >
      {children}
    </MuiCardContent>
  );

export const CardActions: React.FC<CardActionsProps> = ({
  children,
  disableSpacing = false,
  alignment = 'left',
  ...others
}) => {
  const getJustifyContent = () => {
    switch (alignment) {
      case 'center':
        return 'center';
      case 'right':
        return 'flex-end';
      case 'space-between':
        return 'space-between';
      default:
        return 'flex-start';
    }
  };

  return (
    <MuiCardActions
      data-testid={resolveTestId(others, 'card-actions')}
      disableSpacing={disableSpacing}
      sx={{
        justifyContent: getJustifyContent(),
      }}
      {...withoutTestIdProps(others)}
    >
      {children}
    </MuiCardActions>
  );
};

export const CardMedia: React.FC<CardMediaProps> = ({
  component = 'div',
  image,
  title,
  height = CARD_MEDIA_HEIGHT,
  children,
  ...others
}) => (
    <MuiCardMedia
      data-testid={resolveTestId(others, 'card-media')}
      component={component}
      height={height}
      image={image}
      title={title}
      {...withoutTestIdProps(others)}
    >
      {children}
    </MuiCardMedia>
  );
