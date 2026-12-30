import Avatar from '@mui/material/Avatar/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { KeyboardEvent, ReactElement } from 'react';
import React from 'react';

import { chipKeyAction, type ChipKeyArgs } from './Chip.helpers';

import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DELETE_TARGET_PX,
  CHIP_TAP_FLOOR_PX,
  CHIP_DELETE_FOCUS_RING,
  CHIP_EDGE_PX,
  CHIP_FOCUS_RING,
  CHIP_SIZES,
  CHIP_TRANSITION_EASING,
  CHIP_TRANSITION_MS,
  CHIP_TRANSITION_PROPERTIES,
  HOVER_LIFT_PX,
  HOVER_SHADOW,
  SOFT_FOCUS_RING,
} from './Chip.metrics';
import type { ChipProps, ChipWeight } from './Chip.types';
import { chipColours, type ChipColours, type ChipLook } from './Chip.paint';
import { AVATAR_DEFAULTS } from '../Avatar/Avatar.helpers';
import { isOurAvatar } from '../Avatar/Avatar.mark';
import { avatarPaint } from '../Avatar/Avatar.paint';
import { shadowInk } from '../../../tokens/ink';
import { rem, rems, sxRem } from '../../../tokens/relative';

/**
 * A chip is not a native control, so the two keyboard conventions it stands in
 * for are wired by hand: Delete/Backspace removes it, Enter/Space activates it.
 * The DECISION is `chipKeyAction`, which the native half reads too.
 */
export const makeKeyDownHandler =
  (args: ChipKeyArgs & { onClick?: () => void; onDelete?: () => void }) =>
  (event: KeyboardEvent): void => {
    const action = chipKeyAction(event.key, args);
    if (action === null) return;
    event.preventDefault();
    if (action === 'delete') {
      args.onDelete?.();
      return;
    }
    args.onClick?.();
  };

export const avatarFor = (
  avatar: ChipProps['avatar'],
  avatarSrc?: string,
): ReactElement | undefined => {
  if (avatar && React.isValidElement(avatar)) {
    return avatar;
  }
  if (avatarSrc) {
    const { avatarSize } = CHIP_SIZES.medium;
    return <Avatar src={avatarSrc} sx={{ width: sxRem(avatarSize), height: sxRem(avatarSize) }} />;
  }
  return undefined;
};

/** What an avatar can state its own look with; `sx`, `style` and `className` cannot be read, so they count. */
const OWN_LOOK = ['src', 'srcSet', 'sx', 'style', 'className'];

/** What an avatar's disc is painted from: the chip's own colours, or the colour of our `Avatar`. */
type ChipDisc = 'chip' | { avatar: string };

/**
 * The disc the chip paints, over the grey MUI's chip gives every avatar. Our `Avatar` keeps its own ground and ink; a
 * plain element, or MUI's `Avatar`, that states no look has none, so it takes the chip's. Nothing is painted over a
 * picture, over a look of the caller's, or over a component of the caller's, which may paint itself.
 */
export const discOf = (face?: ReactElement): ChipDisc | undefined => {
  if (!face) return undefined;
  const { type, props } = face as ReactElement<Record<string, unknown>>;
  if (OWN_LOOK.some((prop) => props[prop])) return undefined;
  // While it loads, its ground is a shimmer.
  if (isOurAvatar(type)) return props.loading ? undefined : { avatar: String(props.color ?? AVATAR_DEFAULTS.color) };
  const plain = typeof type === 'string' ? type !== 'img' : type === Avatar;
  return plain && !props.color ? 'chip' : undefined;
};

interface ChipStyleArgs {
  variant: ChipProps['variant'];
  color?: ChipProps['color'];
  selected?: boolean;
  clickable?: boolean;
  disabled?: boolean;
  /** The disc of its avatar, where the chip paints it ({@link discOf}). */
  disc?: ChipDisc;
  /** Floor an acting chip at 40px tall below `sm` (`tapFloor`). */
  tapFloor?: boolean;
  /** The label's weight (`weight`). */
  weight?: ChipWeight;
  /** The label's type size in design px (`labelSize`). */
  labelSize?: number;
  /** Set in a running line of text (`inline`). */
  inline?: boolean;
  /** Dash an outlined chip's border (`dashed`). */
  dashed?: boolean;
  /** Deletable with an `onDelete`: MUI makes the root a tab stop (Delete/Backspace removes it). */
  deletes?: boolean;
}

/** The lift's shadow, per mode — the same numbers the native chip reads. */
const hoverShadow = (theme: Theme): string =>
  `0 ${rems(theme, HOVER_SHADOW.offsetY, HOVER_SHADOW.blur)} ${shadowInk(
    theme,
    theme.palette.mode === 'dark' ? HOVER_SHADOW.alphaDark : HOVER_SHADOW.alphaLight,
  )}`;

const lookOf = ({ variant = 'filled', color = 'primary', selected }: ChipStyleArgs): ChipLook => ({ variant, color, selected });

/** An accented soft chip, which rings its own focus. */
const ringsInInk = ({ variant, color }: ChipStyleArgs): boolean => variant === 'soft' && color !== 'neutral';

/** `Chip.paint.ts`'s colours, which the native chip reads too. */
const paintSx = (args: ChipStyleArgs, state: 'rest' | 'pressed'): object => {
  const look = lookOf(args);
  const read = (part: keyof ChipColours) => (theme: Theme) => chipColours(theme, look, state)[part];
  const mark = { color: read('mark') };
  return {
    color: read('words'),
    backgroundColor: (theme: Theme) => chipColours(theme, look, state).ground ?? 'transparent',
    '& .MuiChip-icon': mark,
    '& .MuiChip-deleteIcon': { ...mark, '&:hover': mark },
    // An `inline` chip rings its label in the label's own ink.
    ...(look.variant === 'outlined' && { borderColor: read(args.inline && !args.dashed ? 'words' : 'mark') }),
  };
};

/**
 * A soft chip's focus, in both modes (FUT-4442, FUT-4461): it keeps its resting ground and draws a ring in the ink, so
 * focus shows without the ground.
 */
const inkRingSx = (args: ChipStyleArgs): object => ({
  outlineStyle: 'solid',
  outlineWidth: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.width),
  outlineColor: (theme: Theme) => chipColours(theme, lookOf(args), 'rest').words,
  outlineOffset: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.offset),
});

/** An avatar's disc: its own colours, or the hovered solid of the chip's, neutral too, under the ink that reads on it. */
const discSx = (disc: ChipDisc, color: ChipLook['color'] = 'primary'): object => {
  const paint = (theme: Theme): { ground?: string; words: string } => {
    if (disc === 'chip') return chipColours(theme, { variant: 'filled', color }, 'pressed');
    const { main, contrastText } = avatarPaint(theme, disc.avatar);
    return { ground: main, words: contrastText };
  };
  return { '& .MuiChip-avatar': { color: (theme: Theme) => paint(theme).words, backgroundColor: (theme: Theme) => paint(theme).ground } };
};

const VARIANT_SX = {
  filled: () => ({}),
  // A state is read at a glance: the label is set semibold.
  soft: () => ({ fontWeight: 600 }),
  outlined: ({ dashed }: ChipStyleArgs) => ({ borderWidth: '1px', borderStyle: dashed ? 'dashed' : 'solid' }),
};

/** A chip's colours at rest, under the pointer and in focus. */
const coloursSx = (args: ChipStyleArgs): object => ({
  ...VARIANT_SX[args.variant ?? 'filled'](args),
  ...paintSx(args, 'rest'),
  '&.MuiChip-clickable:hover': paintSx(args, 'pressed'),
  '&.Mui-focusVisible': {
    ...paintSx(args, (args.variant ?? 'filled') === 'filled' ? 'pressed' : 'rest'),
    ...(ringsInInk(args) && inkRingSx(args)),
  },
});

/** A filled chip's shadows: the line inside a fill the page swallows, which takes no width, then `shadow`. */
const edged = (args: ChipStyleArgs, shadow?: (theme: Theme) => string) => (theme: Theme): string | undefined => {
  const { edge } = chipColours(theme, lookOf(args), 'rest');
  const layers = [edge && `inset 0 0 0 ${rem(theme, CHIP_EDGE_PX)} ${edge}`, shadow?.(theme)].filter(Boolean);
  return layers.length > 0 ? layers.join(', ') : undefined;
};

/** Below `sm`, an acting chip is at least {@link CHIP_TAP_FLOOR_PX} tall; above it, its own height. */
const tapFloorSx = (theme: Theme): SxProps<Theme> => ({
  [theme.breakpoints.down('sm')]: { minHeight: rem(theme, CHIP_TAP_FLOOR_PX) },
});

/**
 * A clickable chip's keyboard focus: the two-tone ring ({@link CHIP_FOCUS_RING}),
 * the ink outline on a page-surface halo, so it reads at 3:1 or more on any
 * ground. MUI marks focus with a ground change alone, 1.3:1 to 1.4:1 against the
 * resting chip (FUT-9291). An accented soft chip keeps its own ring in the ink,
 * already held at 3:1 on the page (FUT-4461).
 */
const focusRingSx = (args: ChipStyleArgs): SxProps<Theme> => ({
  '&.Mui-focusVisible': {
    outlineStyle: 'solid',
    outlineWidth: (theme: Theme) => rem(theme, CHIP_FOCUS_RING.width),
    outlineColor: (theme: Theme) => theme.palette.text.primary,
    outlineOffset: (theme: Theme) => rem(theme, CHIP_FOCUS_RING.offset),
    boxShadow: edged(args, (theme) => `0 0 0 ${rem(theme, CHIP_FOCUS_RING.halo)} ${theme.palette.background.paper}`),
  },
});

/**
 * Whether a chip draws {@link focusRingSx}: every chip whose root takes focus, a
 * clickable one or a deletable one (MUI makes an `onDelete` root a tab stop), but
 * not a disabled one, and not an accented soft chip, which keeps its own ring.
 */
const drawsFocusRing = (args: ChipStyleArgs): boolean =>
  !args.disabled &&
  (Boolean(args.clickable) || Boolean(args.deletes)) &&
  !ringsInInk(args);

/** The label's weight under `weight`; the native label reads the same numbers. */
const labelWeightSx = (weight: ChipWeight): SxProps<Theme> => ({ '& .MuiChip-label': { fontWeight: CHIP_LABEL_WEIGHTS[weight] } });

/** `labelSize`: the chip's type, set on the root as MUI sets its own 13px, so the label inherits it. */
const labelSizeSx = (px: number): SxProps<Theme> => ({ fontSize: (theme: Theme) => rem(theme, px) });

/**
 * `inline`: a pill in a running line. MUI's root is already `inline-flex`;
 * its fixed height gives way to the label's, the gap and the raise set it among
 * the words, and the side padding moves from the label to the pill. An
 * outlined one's ring is 2px wide.
 */
const inlineSx = (variant: ChipProps['variant']): SxProps<Theme> => ({
  height: 'auto',
  verticalAlign: (theme: Theme) => rem(theme, CHIP_INLINE.raise),
  marginLeft: (theme: Theme) => rem(theme, CHIP_INLINE.gap),
  borderRadius: (theme: Theme) => rem(theme, CHIP_INLINE.radius),
  paddingLeft: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
  paddingRight: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
  '& .MuiChip-label': { paddingLeft: 0, paddingRight: 0 },
  ...(variant === 'outlined' && { borderWidth: (theme: Theme) => rem(theme, CHIP_INLINE.borderWidth) }),
});

/** What the props add over the chip's look, in order: the focus ring last. */
const chipExtras = (args: ChipStyleArgs): SxProps<Theme>[] => {
  const extras: [unknown, () => unknown][] = [
    [args.disc, () => discSx(args.disc as ChipDisc, args.color)],
    [args.tapFloor && args.clickable, () => tapFloorSx],
    [args.weight, () => labelWeightSx(args.weight as ChipWeight)],
    [args.labelSize !== undefined, () => labelSizeSx(args.labelSize as number)],
    [args.inline, () => inlineSx(args.variant)],
    [drawsFocusRing(args), () => focusRingSx(args)],
  ];
  return extras.filter(([on]) => Boolean(on)).map(([, sx]) => sx()) as SxProps<Theme>[];
};

export const chipStyles = (args: ChipStyleArgs): SxProps<Theme> => {
  const extras = chipExtras(args);
  return extras.length === 0 ? chipLook(args) : ([chipLook(args), ...extras] as SxProps<Theme>);
};

const chipLook = (args: ChipStyleArgs): SxProps<Theme> => {
  const lifts = args.clickable && !args.disabled;

  return {
    ...coloursSx(args),
    boxShadow: edged(args),
    '&:hover': {
      ...(lifts && {
        transform: (theme: Theme) => `translateY(${rem(theme, -HOVER_LIFT_PX)})`,
        boxShadow: edged(args, hoverShadow),
      }),
    },
    '&:active': {
      ...(lifts && {
        transform: 'translateY(0px)',
      }),
    },
    // Its own selector: the `& .MuiChip-deleteIcon` key above sets the
    // glyph's ink, and a second key of the same name would replace it.
    '& .MuiChip-deleteIcon[role="button"]': {
      display: 'inline-flex',
      // A host that floors every `[role="button"]` at a touch size (the super-admin
      // shell does, under 600px) grows this box; the glyph stays in its centre.
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      '&::before': {
        content: '""',
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: (theme: Theme) => rem(theme, CHIP_DELETE_TARGET_PX),
        height: (theme: Theme) => rem(theme, CHIP_DELETE_TARGET_PX),
        transform: 'translate(-50%, -50%)',
      },
      // A two-tone ring: the ink (`text.primary`) inside a halo of the page
      // surface, so it clears 3:1 on any chip ground, light or dark. The glyph's
      // own grey (`currentColor`) read 1.8:1 against the chip (FUT-6468).
      '&:focus-visible': {
        outlineStyle: 'solid',
        outlineWidth: (theme: Theme) => rem(theme, CHIP_DELETE_FOCUS_RING.width),
        outlineColor: (theme: Theme) => theme.palette.text.primary,
        outlineOffset: (theme: Theme) => rem(theme, CHIP_DELETE_FOCUS_RING.offset),
        boxShadow: (theme: Theme) =>
          `0 0 0 ${rem(theme, CHIP_DELETE_FOCUS_RING.halo)} ${theme.palette.background.paper}`,
        borderRadius: '50%',
      },
    },
    // Named properties, never `all`: the focus ring (outline, its offset and the
    // halo's box-shadow) appears at full width in one frame, not grown over 200ms.
    transition: CHIP_TRANSITION_PROPERTIES.map((property) => `${property} ${CHIP_TRANSITION_MS / 1000}s ${CHIP_TRANSITION_EASING}`).join(', '),
  };
};

export const iconWithTestId = (
  icon: ChipProps['icon'],
  testId: string,
): ReactElement | undefined =>
  icon && React.isValidElement(icon)
    ? React.cloneElement(icon as ReactElement, {
        'data-testid': testId,
      } as Record<string, unknown>)
    : undefined;
