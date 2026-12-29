import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { glowAnimation, rippleAnimation, scaleAnimation, slideAnimation } from './RadioGroup.animations';
import { CARD_TINT, CARD_WASH, RADIO_ONE_COLUMN_BELOW } from './RadioGroup.metrics';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { asFieldSize, FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { type Glass, glassOf, inkOnGlass, paneOf } from '../../../tokens/glass';
import { absoluteInk, controlNeutral } from '../../../tokens/ink';
import { rem, remPx, rems } from '../../../tokens/relative';
import { heldOnFill, wordHere } from '../../../tokens/words-on-fill';

/**
 * The segment track's padding (4px at the design scale); its border is the
 * field hairline. Its corner is the segments' radius plus both.
 */
const segmentTrackPadding = (theme: Theme): string => rem(theme, 4);

interface ColorPalette {
  main: string;
  dark?: string;
  hover?: string;
  light?: string;
  contrastText?: string;
}

/** `neutral` is not a MUI palette entry, so it is the controls' neutral tone. */
const neutralPalette = (theme: Theme): ColorPalette => controlNeutral(theme);

/** `danger` is this component's name for the error palette; the rest map straight through. */
const namedPalette = (theme: Theme, color: string): ColorPalette => {
  const colorMap: Record<string, ColorPalette> = {
    primary: theme.palette.primary,
    secondary: theme.palette.secondary,
    success: theme.palette.success,
    warning: theme.palette.warning,
    info: theme.palette.info,
    danger: theme.palette.error,
  };

  return colorMap[color] || theme.palette.primary;
};

/**
 * Resolves a colour name to a full palette, filling any step the theme leaves
 * out from `main` and then from the primary palette. Split into three so the
 * fallback chains do not all count against one function.
 */
export const getColorFromTheme = (theme: Theme, color: string): ColorPalette => {
  if (color === 'neutral') {
    return neutralPalette(theme);
  }

  const palette = namedPalette(theme, color);
  const { primary } = theme.palette;

  // namedPalette always yields a palette, so these need no optional chaining;
  // each step still falls back to `main` and then to primary when the theme
  // leaves it out.
  return {
    main: palette.main || primary.main,
    dark: palette.dark || palette.main || primary.dark,
    hover: palette.hover,
    light: palette.light || palette.main || primary.light,
    contrastText: palette.contrastText || absoluteInk(theme).white,
  };
};

type SizeKey = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const pickSize = <T,>(map: Record<SizeKey, T>, size: string): T => map[size as SizeKey] ?? map.md;

const CARD_SIZES: Record<SizeKey, (theme: Theme) => CSSObject> = {
  xs: (theme) => ({ padding: rem(theme, 8), minHeight: rem(theme, 60) }),
  sm: (theme) => ({ padding: rem(theme, 12), minHeight: rem(theme, 70) }),
  md: (theme) => ({ padding: rem(theme, 16), minHeight: rem(theme, 80) }),
  lg: (theme) => ({ padding: rem(theme, 20), minHeight: rem(theme, 90) }),
  xl: (theme) => ({ padding: rem(theme, 24), minHeight: rem(theme, 100) }),
};

const BUTTON_SIZES: Record<SizeKey, (theme: Theme) => CSSObject> = {
  xs: (theme) => ({ padding: rems(theme, 6, 12), fontSize: rem(theme, 12), minHeight: rem(theme, 32) }),
  sm: (theme) => ({ padding: rems(theme, 8, 16), fontSize: rem(theme, 14), minHeight: rem(theme, 36) }),
  md: (theme) => ({ padding: rems(theme, 10, 20), fontSize: rem(theme, 16), minHeight: rem(theme, 40) }),
  lg: (theme) => ({ padding: rems(theme, 12, 24), fontSize: rem(theme, 18), minHeight: rem(theme, 44) }),
  xl: (theme) => ({ padding: rems(theme, 14, 28), fontSize: rem(theme, 20), minHeight: rem(theme, 48) }),
};

const SEGMENT_SIZES: Record<SizeKey, (theme: Theme) => CSSObject> = {
  xs: (theme) => ({ padding: rems(theme, 4, 8), fontSize: rem(theme, 12) }),
  sm: (theme) => ({ padding: rems(theme, 6, 12), fontSize: rem(theme, 14) }),
  md: (theme) => ({ padding: rems(theme, 8, 16), fontSize: rem(theme, 16) }),
  lg: (theme) => ({ padding: rems(theme, 10, 20), fontSize: rem(theme, 18) }),
  xl: (theme) => ({ padding: rems(theme, 12, 24), fontSize: rem(theme, 20) }),
};

export interface SurfaceFlags {
  selected?: boolean;
  customColor?: string;
  glass?: boolean;
  gradient?: boolean;
  glow?: boolean;
  customSize?: string;
  animated?: boolean;
}

/** The pane under the words of the glass look. */
const thinGlass = (theme: Theme): Glass => paneOf(theme.palette.background.paper, 0.1);

export const formLabelSx = (theme: Theme, glass?: boolean, error?: boolean): CSSObject => ({
  marginBottom: theme.spacing(2),
  fontWeight: 600,
  color: error ? theme.palette.error.main : wordHere(theme, 'primary', glass ? thinGlass(theme) : undefined),
  ...(glass && {
    backgroundColor: alpha(theme.palette.background.paper, 0.1),
    backdropFilter: `blur(${rem(theme, 10)})`,
    padding: rems(theme, 8, 12),
    borderRadius: rem(theme, 8),
    border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    display: 'inline-block',
  }),
});

/** The card's resting surface, before glass/gradient/glow override parts of it. */
const cardBase = (theme: Theme, flags: SurfaceFlags, palette: ColorPalette): CSSObject => {
  const { selected, animated, customSize = 'md' } = flags;

  return {
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    border: `${rem(theme, 2)} solid ${selected ? palette.main : fieldEdge(theme)}`,
    backgroundColor: selected ? alpha(palette.main, CARD_TINT.roomy) : theme.palette.background.paper,
    position: 'relative' as const,
    overflow: 'hidden' as const,
    // The card is the radio (keyboard focus lands on it): a ring that shows where.
    '&:focus-visible': { outline: `${rem(theme, 2)} solid ${palette.main}`, outlineOffset: rem(theme, 2) },
    ...(animated && { animation: `${slideAnimation(theme)} 0.4s ease-out` }),
    // A radial wash that grows from the centre as the card is selected or hovered.
    '&::before': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: selected ? '100%' : '0',
      height: selected ? '100%' : '0',
      background: `radial-gradient(circle, ${alpha(palette.main, CARD_WASH)} 0%, transparent 70%)`,
      transform: 'translate(-50%, -50%)',
      transition: 'all 0.5s ease',
      borderRadius: '50%',
    },
    '&:hover': {
      borderColor: palette.main,
      backgroundColor: alpha(palette.main, CARD_TINT.hovered),
      transform: `translateY(${rem(theme, -2)}) scale(1.02)`,
      boxShadow: `${theme.shadows[4]}, 0 ${rems(theme, 10, 30, -5)} ${alpha(palette.main, 0.2)}`,
      '&::before': { width: '120%', height: '120%' },
    },
    '&:active': { transform: 'scale(0.98)' },
    ...pickSize(CARD_SIZES, customSize)(theme),
  };
};

/** `xs`/`sm` cards: the compact, flat face a form uses (FUT-4477). */
export const isCompactCard = (size: string | undefined): boolean => size === 'xs' || size === 'sm';

/**
 * The compact card is flat: a 1 px divider edge (the chosen one in the colour),
 * a 10 px radius, a plain tint when chosen, and no elevation, wash, glow or
 * scale — four of them sit side by side in a form, where motion and depth
 * would be noise. Hover only colours the edge.
 */
const compactCardSx = (theme: Theme, flags: SurfaceFlags, palette: ColorPalette): CSSObject => {
  const { selected, customSize = 'sm' } = flags;
  return {
    cursor: 'pointer',
    position: 'relative' as const,
    boxShadow: 'none',
    borderRadius: rem(theme, 10),
    border: `1px solid ${selected ? palette.main : theme.palette.divider}`,
    backgroundColor: selected ? alpha(palette.main, CARD_TINT.compact) : theme.palette.background.paper,
    transition: 'border-color 0.2s ease, background-color 0.2s ease',
    padding: customSize === 'xs' ? rem(theme, 8) : rems(theme, 12, 14),
    '&:hover': { borderColor: palette.main },
    '&:focus-visible': { outline: `${rem(theme, 2)} solid ${palette.main}`, outlineOffset: rem(theme, 2) },
  };
};

export const radioCardSx = (theme: Theme, flags: SurfaceFlags): CSSObject => {
  const { selected, customColor = 'primary', glass, gradient, glow } = flags;
  const palette = getColorFromTheme(theme, customColor);
  if (isCompactCard(flags.customSize)) return compactCardSx(theme, flags, palette);

  return {
    ...cardBase(theme, flags, palette),
    ...(glass && {
      backgroundColor: alpha(selected ? palette.main : theme.palette.background.paper, CARD_TINT.glass),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    }),
    ...(gradient &&
      selected && {
        background: `linear-gradient(135deg, ${alpha(palette.main, CARD_WASH)}, ${alpha(palette.light || palette.main, CARD_TINT.roomy)})`,
        borderColor: palette.main,
      }),
    ...(glow &&
      selected && {
        animation: `${glowAnimation(theme)} 2s ease-in-out infinite`,
        boxShadow: `0 0 ${rem(theme, 15)} ${alpha(palette.main, 0.4)}`,
      }),
  };
};

/** The pill button's resting surface, before glass/gradient override parts of it. */
const buttonBase = (theme: Theme, flags: SurfaceFlags, palette: ColorPalette): CSSObject => {
  const { selected, animated, customSize = 'md' } = flags;
  const onFill = palette.contrastText || absoluteInk(theme).white;
  const inkOver = (wash?: Glass): string => (selected ? onFill : wordHere(theme, 'primary', wash));

  return {
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    fontWeight: 500,
    border: `${FIELD_BORDER_WIDTH}px solid ${selected ? palette.main : fieldEdge(theme)}`,
    backgroundColor: selected ? palette.main : 'transparent',
    color: inkOver(),
    position: 'relative' as const,
    overflow: 'hidden' as const,
    ...(animated && selected && { animation: `${scaleAnimation} 0.3s ease-out` }),
    // Sized to zero until pressed, when the ripple keyframes expand it.
    '&::after': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: 0,
      height: 0,
      borderRadius: '50%',
      backgroundColor: alpha(onFill, 0.3),
      transform: 'translate(-50%, -50%)',
      pointerEvents: 'none' as const,
    },
    '&:active::after': {
      animation: `${rippleAnimation} 0.6s ease-out`,
      width: '100%',
      height: '100%',
    },
    '&:hover': {
      borderColor: palette.main,
      backgroundColor: selected ? (palette.hover ?? palette.dark) : alpha(palette.main, 0.1),
      // The hovered ground is not the resting one, which may be glass: its ink goes with it.
      color: inkOver(paneOf(palette.main, 0.1)),
      transform: `translateY(${rem(theme, -1)}) scale(1.02)`,
      boxShadow: `0 ${rems(theme, 4, 12)} ${alpha(palette.main, 0.2)}`,
    },
    '&:active': { transform: 'scale(0.98)' },
    ...pickSize(BUTTON_SIZES, customSize)(theme),
    // The theme's field height for the size, in place of the table's own.
    minHeight: fieldHeight(theme, asFieldSize(customSize)),
    paddingTop: 0,
    paddingBottom: 0,
  };
};

/** A chosen pill of glass. */
const chosenGlass = (color: string): Glass => paneOf(color, 0.8);

/** The ink on a chosen pill of glass: what is behind it shows, so the ink is read on the mix. */
const glassInk = (theme: Theme, { main, contrastText }: ColorPalette): string => {
  const absolutes = absoluteInk(theme);
  return inkOnGlass(theme, contrastText || absolutes.white, chosenGlass(main), absolutes);
};

export const buttonRadioSx = (theme: Theme, flags: SurfaceFlags): CSSObject => {
  const { selected, customColor = 'primary', glass, gradient } = flags;
  const palette = getColorFromTheme(theme, customColor);

  return {
    ...buttonBase(theme, flags, palette),
    ...(glass && {
      backgroundColor: selected
        ? glassOf(chosenGlass(palette.main))
        : alpha(theme.palette.background.paper, 0.1),
      ...(!selected && { color: wordHere(theme, 'primary', thinGlass(theme)) }),
      ...(selected && !gradient && { color: glassInk(theme, palette) }),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
    }),
    ...(gradient &&
      selected && {
        background: `linear-gradient(135deg, ${palette.main}, ${palette.hover ?? palette.dark})`,
        border: 'none',
      }),
  };
};

/** The wash under every segment that is not chosen. */
const segmentTrack = (theme: Theme, { main }: ColorPalette, glass?: boolean): Glass => (glass ? thinGlass(theme) : paneOf(main, 0.05));

export const segmentContainerSx = (
  theme: Theme,
  glass?: boolean,
  customColor = 'primary',
): CSSObject => {
  const palette = getColorFromTheme(theme, customColor);

  return {
    padding: segmentTrackPadding(theme),
    // Concentric with the segments inside it, which take the field radius.
    borderRadius: fieldRadius(theme) + remPx(theme, 4) + FIELD_BORDER_WIDTH,
    backgroundColor: glassOf(segmentTrack(theme, palette, glass)),
    backdropFilter: glass ? `blur(${rem(theme, 20)})` : 'none',
    border: `${FIELD_BORDER_WIDTH}px solid ${alpha(theme.palette.divider, 0.2)}`,
    display: 'flex',
    gap: rem(theme, 2),
  };
};

/**
 * An underline that grows from the centre outwards, and is already full width
 * when the segment is the selected one.
 */
const segmentUnderline = (theme: Theme, color: string, selected: boolean): CSSObject => ({
  content: '""',
  position: 'absolute',
  bottom: 0,
  left: selected ? 0 : '50%',
  width: selected ? '100%' : 0,
  height: rem(theme, 2),
  backgroundColor: color,
  transition: 'all 0.3s ease',
  transform: selected ? 'translateX(0)' : 'translateX(-50%)',
});

export const segmentButtonSx = (theme: Theme, flags: SurfaceFlags): CSSObject => {
  const { selected, customColor = 'primary', customSize = 'md', animated, glass } = flags;
  const palette = getColorFromTheme(theme, customColor);

  return {
    flex: 1,
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    fontWeight: 500,
    backgroundColor: selected ? theme.palette.background.paper : 'transparent',
    color: selected ? palette.main : wordHere(theme, 'secondary', segmentTrack(theme, palette, glass)),
    boxShadow: selected
      ? `${theme.shadows[2]}, inset 0 ${rems(theme, 1, 3)} ${alpha(palette.main, 0.1)}`
      : 'none',
    position: 'relative' as const,
    overflow: 'hidden' as const,
    ...(animated && selected && { animation: `${scaleAnimation} 0.3s ease-out` }),
    '&::before': segmentUnderline(theme, palette.main, Boolean(selected)),
    '&:hover': {
      backgroundColor: selected
        ? theme.palette.background.paper
        : alpha(theme.palette.action.hover, 0.08),
      color: selected ? palette.main : heldOnFill(theme, palette.main, segmentTrack(theme, palette, glass)),
      '&::before': { width: '100%', left: 0, transform: 'translateX(0)' },
    },
    '&:active': { transform: 'scale(0.98)' },
    ...pickSize(SEGMENT_SIZES, customSize)(theme),
    // Each segment is a field; the track around it adds its own inset.
    minHeight: fieldHeight(theme, asFieldSize(customSize)),
    paddingTop: 0,
    paddingBottom: 0,
  };
};

/**
 * `columns`: the options in `columns` equal tracks, row by row. With a long
 * label the tracks fall to one while the group (the root's `inline-size`
 * container) is narrower than {@link RADIO_ONE_COLUMN_BELOW}px.
 */
export const columnsSx = (theme: Theme, columns: number, long: boolean): CSSObject => ({
  display: 'grid',
  gridTemplateColumns: `repeat(${Math.max(1, Math.floor(columns))}, minmax(0, 1fr))`,
  ...(long && columns > 1
    ? { [`@container radio-group (width < ${rem(theme, RADIO_ONE_COLUMN_BELOW)})`]: { gridTemplateColumns: 'minmax(0, 1fr)' } }
    : {}),
});

/**
 * The root a `columns` group with a long label measures itself on: a named
 * `inline-size` container. Only then, since an `inline-size` container takes no
 * width from its content and a shrink-to-fit parent would collapse it.
 */
export const COLUMNS_CONTAINER = { containerType: 'inline-size', containerName: 'radio-group' } as const;
