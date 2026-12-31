import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { glowAnimation, rippleAnimation, scaleAnimation, slideAnimation } from './RadioGroup.animations';
import { RADIO_ONE_COLUMN_BELOW } from './RadioGroup.metrics';

import { choiceColours } from '../../../tokens/choice-paint';
import { controlRole } from '../../../tokens/control-role';
import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadius } from '../../../tokens/field-radius';
import { asFieldSize, FIELD_BORDER_WIDTH, fieldHeight } from '../../../tokens/field-height';
import { radioCard, type RadioCardColours, radioPane, type RadioPartColours, radioPill, type RadioPillColours, radioRow, radioSegment, type RadioWords, radioWord } from '../../../tokens/radio-paint';
import { rem, remPx, rems } from '../../../tokens/relative';

/**
 * The segment track's padding (4px at the design scale); its border is the
 * field hairline. Its corner is the segments' radius plus both.
 */
const segmentTrackPadding = (theme: Theme): string => rem(theme, 4);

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

/** The colours of a card in the look and the state its flags name. */
export const cardColours = (theme: Theme, { selected, customColor, customSize, glass, gradient }: SurfaceFlags): RadioCardColours =>
  radioCard(theme, { ...controlRole(theme, customColor), selected, compact: isCompactCard(customSize), glass, gradient });

/** Where a word of the group stands: `cards` is the colour of a group of roomy cards, `pills` of one of buttons. */
export interface GroupWord {
  glass?: boolean;
  error?: boolean;
  cards?: string;
  pills?: string;
  glow?: boolean;
}

export const groupWord = (theme: Theme, quiet: 'primary' | 'secondary', { glass, error, cards, pills, glow }: GroupWord): string => {
  const card = cards === undefined ? undefined : { ...controlRole(theme, cards), glow };
  const pill = pills === undefined ? undefined : { ...controlRole(theme, pills), pill: true };
  return radioWord(theme, error ? 'error' : quiet, { glass, card: card ?? pill });
};

export const formLabelSx = (theme: Theme, where: GroupWord): CSSObject => {
  const { glass } = where;
  const { pane, edge } = radioPane(theme);
  return {
    marginBottom: theme.spacing(2),
    fontWeight: 600,
    '&, &.Mui-focused': { color: groupWord(theme, 'primary', where) },
    ...(glass && {
      backgroundColor: pane,
      backdropFilter: `blur(${rem(theme, 10)})`,
      padding: rems(theme, 8, 12),
      borderRadius: rem(theme, 8),
      border: `1px solid ${edge}`,
      display: 'inline-block',
    }),
  };
};

/** The dot of an option: its marks in each state, and the washes that answer a pointer, a finger and the keyboard, under it. */
export const markSx = (theme: Theme, color: string, isFramed: boolean): CSSObject => {
  const role = controlRole(theme, color);
  const { un, on, off } = radioRow(theme, role, isFramed).marks;
  const { hover, ripple } = choiceColours(theme, role.role);
  const touched = (ink: string): CSSObject => ({
    '&:hover, &:active, &.Mui-focusVisible': { color: ink },
    '&.Mui-focusVisible': { outline: `${rem(theme, 2)} solid ${ink}`, outlineOffset: rem(theme, -2) },
  });
  return {
    '&&': {
      color: un.rest,
      '& > span:not(.MuiTouchRipple-root)': { zIndex: 1 },
      '& .MuiTouchRipple-root': { color: ripple },
      '&:hover': { backgroundColor: hover },
      ...touched(un.touched),
      '&.Mui-checked': { color: on.rest, ...touched(on.touched) },
      '&&.Mui-disabled': { color: off },
    },
  };
};

/** The words of an option, and of one that is chosen or off, on what its row paints. */
export const optionSx = (theme: Theme, color: string, isFramed: boolean): CSSObject => {
  const { un, on, offWords } = radioRow(theme, controlRole(theme, color), isFramed);
  const words = ({ word, note }: RadioWords): CSSObject => ({
    '&, & .MuiFormControlLabel-label': { color: word },
    '& .MuiTypography-caption': { color: note },
  });
  return { ...words(un), '&:has(.Mui-checked)': words(on), '&&.Mui-disabled': words(offWords) };
};

/** The card's resting surface, before glass/gradient/glow override parts of it. */
const cardBase = (theme: Theme, flags: SurfaceFlags, colours: RadioCardColours): CSSObject => {
  const { selected, animated, customSize = 'md' } = flags;

  return {
    cursor: 'pointer',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    border: `${rem(theme, 2)} solid ${selected ? colours.edge : fieldEdge(theme)}`,
    backgroundColor: colours.ground,
    position: 'relative' as const,
    overflow: 'hidden' as const,
    // The card is the radio (keyboard focus lands on it): a ring that shows where.
    '&:focus-visible': { outline: `${rem(theme, 2)} solid ${colours.edge}`, outlineOffset: rem(theme, 2) },
    ...(animated && { animation: `${slideAnimation(theme)} 0.4s ease-out` }),
    // A radial wash that grows from the centre as the card is selected or hovered.
    '&::before': {
      content: '""',
      position: 'absolute',
      top: '50%',
      left: '50%',
      width: selected ? '100%' : '0',
      height: selected ? '100%' : '0',
      background: colours.wash,
      transform: 'translate(-50%, -50%)',
      transition: 'all 0.5s ease',
      borderRadius: '50%',
    },
    '&:hover': {
      borderColor: colours.edge,
      backgroundColor: colours.hover,
      transform: `translateY(${rem(theme, -2)}) scale(1.02)`,
      boxShadow: `${theme.shadows[4]}, 0 ${rems(theme, 10, 30, -5)} ${colours.halo.hover}`,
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
const compactCardSx = (theme: Theme, flags: SurfaceFlags, colours: RadioCardColours): CSSObject => {
  const { selected, customSize = 'sm' } = flags;
  return {
    cursor: 'pointer',
    position: 'relative' as const,
    boxShadow: 'none',
    borderRadius: rem(theme, 10),
    border: `1px solid ${selected ? colours.edge : theme.palette.divider}`,
    backgroundColor: colours.ground,
    transition: 'border-color 0.2s ease, background-color 0.2s ease',
    padding: customSize === 'xs' ? rem(theme, 8) : rems(theme, 12, 14),
    '&:hover': { borderColor: colours.edge },
    '&:focus-visible': { outline: `${rem(theme, 2)} solid ${colours.edge}`, outlineOffset: rem(theme, 2) },
  };
};

export const radioCardSx = (theme: Theme, flags: SurfaceFlags): CSSObject => {
  const { selected, glass, glow } = flags;
  const colours = cardColours(theme, flags);
  if (isCompactCard(flags.customSize)) return compactCardSx(theme, flags, colours);

  return {
    ...cardBase(theme, flags, colours),
    // A see-through card counts what lies around it, and not the light MUI lays on paper by night.
    ...(colours.layers && { backgroundImage: 'none' }),
    ...(glass && {
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${colours.pane}`,
    }),
    ...(colours.image && {
      background: colours.image,
      borderColor: colours.edge,
    }),
    ...(glow &&
      selected && {
        animation: `${glowAnimation(theme, colours.halo.chosen)} 2s ease-in-out infinite`,
        boxShadow: `0 0 ${rem(theme, 15)} ${colours.halo.chosen}`,
      }),
  };
};

/** What a finger does to a pill or a segment: the colour grows under its words, and MUI's ripple, which lies over them, is not drawn. */
const pressedSx = ({ press }: RadioPartColours): CSSObject => ({
  '& > *': { position: 'relative', zIndex: 1 },
  '& .MuiTouchRipple-root': { display: 'none' },
  // Sized to zero until pressed, when the ripple keyframes expand it.
  '&::after': {
    content: '""',
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 0,
    height: 0,
    borderRadius: '50%',
    backgroundColor: press,
    transform: 'translate(-50%, -50%)',
    pointerEvents: 'none' as const,
  },
  '&:active::after': {
    animation: `${rippleAnimation} 0.6s ease-out`,
    width: '100%',
    height: '100%',
  },
});

/** The keyboard's ring, inside the part: a group may stand in a frame that would cut one outside. */
const ringSx = (theme: Theme, ink: string): CSSObject => ({
  '&.Mui-focusVisible': { outline: `${rem(theme, 2)} solid ${ink}`, outlineOffset: rem(theme, -4) },
});

/** The pill button's resting surface, before glass/gradient override parts of it. */
const buttonBase = (theme: Theme, flags: SurfaceFlags, colours: RadioPillColours): CSSObject => {
  const { selected, animated, customSize = 'md' } = flags;
  const { rest, hover, line, halo, off } = colours;

  return {
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    fontWeight: 500,
    border: `${FIELD_BORDER_WIDTH}px solid ${selected ? line : fieldEdge(theme)}`,
    backgroundColor: rest.ground,
    color: rest.ink,
    position: 'relative' as const,
    overflow: 'hidden' as const,
    ...(animated && selected && { animation: `${scaleAnimation} 0.3s ease-out` }),
    ...pressedSx(colours),
    ...ringSx(theme, selected ? hover.ink : line),
    '&:hover': {
      borderColor: line,
      backgroundColor: hover.ground,
      // The hovered ground is not the resting one, which may be glass: its ink goes with it.
      color: hover.ink,
      transform: `translateY(${rem(theme, -1)}) scale(1.02)`,
      boxShadow: `0 ${rems(theme, 4, 12)} ${halo}`,
    },
    '&:active': { transform: 'scale(0.98)' },
    '&.Mui-disabled': { color: off },
    ...pickSize(BUTTON_SIZES, customSize)(theme),
    // The theme's field height for the size, in place of the table's own.
    minHeight: fieldHeight(theme, asFieldSize(customSize)),
    paddingTop: 0,
    paddingBottom: 0,
  };
};

export const buttonRadioSx = (theme: Theme, flags: SurfaceFlags): CSSObject => {
  const { selected, customColor, glass, gradient } = flags;
  const colours = radioPill(theme, { ...controlRole(theme, customColor), selected, glass, gradient });

  return {
    ...buttonBase(theme, flags, colours),
    ...(glass && {
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${colours.pane}`,
    }),
    ...(colours.image && {
      background: colours.image,
      border: 'none',
    }),
  };
};

export const segmentContainerSx = (theme: Theme, glass?: boolean, customColor?: string): CSSObject => {
  const { track, pane } = radioSegment(theme, { ...controlRole(theme, customColor), glass });

  return {
    padding: segmentTrackPadding(theme),
    // Concentric with the segments inside it, which take the field radius.
    borderRadius: fieldRadius(theme) + remPx(theme, 4) + FIELD_BORDER_WIDTH,
    backgroundColor: track,
    backdropFilter: glass ? `blur(${rem(theme, 20)})` : 'none',
    border: `${FIELD_BORDER_WIDTH}px solid ${pane}`,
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
  const { selected, customColor, customSize = 'md', animated, glass } = flags;
  const colours = radioSegment(theme, { ...controlRole(theme, customColor), selected, glass });
  const { rest, hover, line, inner, off } = colours;

  return {
    flex: 1,
    borderRadius: fieldRadius(theme),
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    fontWeight: 500,
    backgroundColor: rest.ground,
    color: rest.ink,
    boxShadow: selected ? `${theme.shadows[2]}, inset 0 ${rems(theme, 1, 3)} ${inner}` : 'none',
    position: 'relative' as const,
    overflow: 'hidden' as const,
    ...(animated && selected && { animation: `${scaleAnimation} 0.3s ease-out` }),
    ...pressedSx(colours),
    ...ringSx(theme, line),
    '&::before': segmentUnderline(theme, line, Boolean(selected)),
    '&:hover': {
      backgroundColor: hover.ground,
      color: hover.ink,
      '&::before': { width: '100%', left: 0, transform: 'translateX(0)' },
    },
    '&:active': { transform: 'scale(0.98)' },
    '&.Mui-disabled': { color: off },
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
