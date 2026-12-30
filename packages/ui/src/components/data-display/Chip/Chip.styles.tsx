import Avatar from '@mui/material/Avatar/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { KeyboardEvent, ReactElement } from 'react';
import React from 'react';

import { chipKeyAction, type ChipKeyArgs } from './Chip.helpers';

import {
  CHIP_AVATAR_PX,
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DELETE_TARGET_PX,
  CHIP_TAP_FLOOR_PX,
  CHIP_EDGE_PX,
  CHIP_FOCUS_RING,
  CHIP_TRANSITION_EASING,
  CHIP_TRANSITION_MS,
  CHIP_TRANSITION_PROPERTIES,
  HOVER_LIFT_PX,
  HOVER_SHADOW,
} from './Chip.metrics';
import type { ChipProps, ChipWeight } from './Chip.types';
import { chipColours, type ChipLook } from './Chip.paint';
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
    const side = sxRem(CHIP_AVATAR_PX);
    return <Avatar src={avatarSrc} sx={{ width: side, height: side }} />;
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

interface ChipStyleArgs extends ChipLook {
  clickable: boolean;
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

/** One layer of a chip's `sx`, read off the theme. */
type Styles = (theme: Theme) => object;

/** An accented soft chip, which rings its own focus. */
const ringsInInk = ({ variant, color }: ChipLook): boolean => variant === 'soft' && color !== 'neutral';

/** `Chip.paint.ts`'s colours, which the native chip reads too. An `inline` outlined chip rings its label in the label's own ink. */
const paintSx = (theme: Theme, { inline, dashed, ...look }: ChipStyleArgs, state: 'rest' | 'pressed'): object => {
  const { ground = 'transparent', words, mark } = chipColours(theme, look, state);
  const glyph = { color: mark };
  return {
    color: words,
    backgroundColor: ground,
    '& .MuiChip-icon': glyph,
    '& .MuiChip-deleteIcon': { ...glyph, '&:hover': glyph },
    ...(look.variant === 'outlined' && { borderColor: inline && !dashed ? words : mark }),
  };
};

/** A keyboard-focus outline in `ink`, {@link CHIP_FOCUS_RING}'s width and offset. */
const outlineSx = (theme: Theme, ink: string): object => ({
  outlineStyle: 'solid',
  outlineWidth: rem(theme, CHIP_FOCUS_RING.width),
  outlineColor: ink,
  outlineOffset: rem(theme, CHIP_FOCUS_RING.offset),
});

/**
 * The two-tone focus ring ({@link CHIP_FOCUS_RING}): the ink inside a halo of the page surface, so it reads at 3:1 or more
 * on any chip and any ground. `edge` is a shadow the chip keeps under it.
 */
const focusRing = (theme: Theme, edge?: string): object => ({
  ...outlineSx(theme, theme.palette.text.primary),
  boxShadow: shadows(edge, `0 0 0 ${rem(theme, CHIP_FOCUS_RING.halo)} ${theme.palette.background.paper}`),
});

const shadows = (...layers: (string | undefined)[]): string | undefined => layers.filter(Boolean).join(', ') || undefined;

/** The line inside a fill the page swallows: a shadow, so it takes no width. */
const edgeShadow = (theme: Theme, look: ChipLook): string | undefined => {
  const { edge } = chipColours(theme, look, 'rest');
  return edge && `inset 0 0 0 ${rem(theme, CHIP_EDGE_PX)} ${edge}`;
};

/** An avatar's disc: its own colours, or the hovered solid of the chip's, neutral too, under the ink that reads on it. */
const discSx = (theme: Theme, disc: ChipDisc, color: ChipLook['color']): object => {
  if (disc !== 'chip') {
    const { main, contrastText } = avatarPaint(theme, disc.avatar);
    return { '& .MuiChip-avatar': { color: contrastText, backgroundColor: main } };
  }
  const { ground, words } = chipColours(theme, { variant: 'filled', color }, 'pressed');
  return { '& .MuiChip-avatar': { color: words, backgroundColor: ground } };
};

/**
 * `inline`: a pill in a running line. MUI's root is already `inline-flex`;
 * its fixed height gives way to the label's, the gap and the raise set it among
 * the words, and the side padding moves from the label to the pill. An
 * outlined one's ring is 2px wide.
 */
const inlineSx = (theme: Theme, { variant }: ChipLook): object => {
  const padding = rem(theme, CHIP_INLINE.paddingX);
  return {
    height: 'auto',
    verticalAlign: rem(theme, CHIP_INLINE.raise),
    marginLeft: rem(theme, CHIP_INLINE.gap),
    borderRadius: rem(theme, CHIP_INLINE.radius),
    paddingLeft: padding,
    paddingRight: padding,
    '& .MuiChip-label': { paddingLeft: 0, paddingRight: 0 },
    ...(variant === 'outlined' && { borderWidth: rem(theme, CHIP_INLINE.borderWidth) }),
  };
};

/** What the props add over the chip's look, in order: the focus ring last. */
const chipExtras = (args: ChipStyleArgs): (false | Styles)[] => {
  const { clickable, disabled, disc, tapFloor, weight, labelSize, inline, deletes } = args;
  return [
    !!disc && ((theme) => discSx(theme, disc, args.color)),
    // Below `sm`, an acting chip is at least {@link CHIP_TAP_FLOOR_PX} tall; above it, its own height.
    !!tapFloor && clickable && ((theme) => ({ [theme.breakpoints.down('sm')]: { minHeight: rem(theme, CHIP_TAP_FLOOR_PX) } })),
    // The native label reads the same weights.
    !!weight && (() => ({ '& .MuiChip-label': { fontWeight: CHIP_LABEL_WEIGHTS[weight] } })),
    // On the root, as MUI sets its own 13px, so the label inherits it.
    labelSize !== undefined && ((theme) => ({ fontSize: rem(theme, labelSize) })),
    !!inline && ((theme) => inlineSx(theme, args)),
    // Every chip whose root takes focus. MUI marks it with a ground change alone, 1.3:1 to 1.4:1 against the resting
    // chip (FUT-9291). An accented soft chip keeps its own ring in the ink (FUT-4461).
    !disabled && (clickable || !!deletes) && !ringsInInk(args) && ((theme) => ({ '&.Mui-focusVisible': focusRing(theme, edgeShadow(theme, args)) })),
  ];
};

/** `soft`: a state is read at a glance, so the label is set semibold. */
const variantSx = ({ variant, dashed }: ChipStyleArgs): object | false =>
  variant === 'soft' ? { fontWeight: 600 } : variant === 'outlined' && { borderWidth: '1px', borderStyle: dashed ? 'dashed' : 'solid' };

/** The delete control's hit area, and the ring of a tab stop of its own. */
const deleteSx = (theme: Theme): object => {
  const target = rem(theme, CHIP_DELETE_TARGET_PX);
  return {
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
      width: target,
      height: target,
      transform: 'translate(-50%, -50%)',
    },
    // The glyph's own grey (`currentColor`) read 1.8:1 against the chip (FUT-6468).
    '&:focus-visible': { ...focusRing(theme), borderRadius: '50%' },
  };
};

/** The lift a clickable chip takes under the pointer, with its shadow, per mode: the same numbers the native chip reads. */
const liftSx = (theme: Theme, edge?: string): object => {
  const { offsetY, blur, alphaDark, alphaLight } = HOVER_SHADOW;
  const ink = shadowInk(theme, theme.palette.mode === 'dark' ? alphaDark : alphaLight);
  return {
    '&:hover': {
      transform: `translateY(${rem(theme, -HOVER_LIFT_PX)})`,
      boxShadow: shadows(edge, `0 ${rems(theme, offsetY, blur)} ${ink}`),
    },
    '&:active': { transform: 'translateY(0px)' },
  };
};

const chipLook = (args: ChipStyleArgs): Styles => (theme) => {
  const edge = edgeShadow(theme, args);
  return {
    ...variantSx(args),
    ...paintSx(theme, args, 'rest'),
    '&.MuiChip-clickable:hover': paintSx(theme, args, 'pressed'),
    // A soft chip keeps its resting ground in focus, in both modes, and an accented one draws its ring in the ink
    // (FUT-4442, FUT-4461).
    '&.Mui-focusVisible': {
      ...paintSx(theme, args, args.variant === 'filled' ? 'pressed' : 'rest'),
      ...(ringsInInk(args) && outlineSx(theme, chipColours(theme, args, 'rest').words)),
    },
    boxShadow: edge,
    ...(args.clickable && !args.disabled && liftSx(theme, edge)),
    // Its own selector: the `& .MuiChip-deleteIcon` key above sets the
    // glyph's ink, and a second key of the same name would replace it.
    '& .MuiChip-deleteIcon[role="button"]': deleteSx(theme),
    // Named properties, never `all`: the focus ring (outline, its offset and the
    // halo's box-shadow) appears at full width in one frame, not grown over 200ms.
    transition: CHIP_TRANSITION_PROPERTIES.map((property) => `${property} ${CHIP_TRANSITION_MS / 1000}s ${CHIP_TRANSITION_EASING}`).join(', '),
  };
};

export const chipStyles = (args: ChipStyleArgs): SxProps<Theme> => [chipLook(args), ...chipExtras(args)] as SxProps<Theme>;

export const iconWithTestId = (
  icon: ChipProps['icon'],
  testId: string,
): ReactElement | undefined =>
  icon && React.isValidElement(icon)
    ? React.cloneElement(icon as ReactElement, {
        'data-testid': testId,
      } as Record<string, unknown>)
    : undefined;
