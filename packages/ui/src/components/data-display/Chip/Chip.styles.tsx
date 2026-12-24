import Avatar from '@mui/material/Avatar/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { KeyboardEvent, ReactElement } from 'react';
import React from 'react';

import { chipKeyAction, type ChipKeyArgs } from './Chip.helpers';
import { alpha } from '@mui/material/styles/index.js';

import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DELETE_TARGET_PX,
  CHIP_TAP_FLOOR_PX,
  CHIP_DELETE_FOCUS_RING,
  CHIP_SIZES,
  CHIP_TRANSITION_EASING,
  CHIP_TRANSITION_MS,
  DELETE_ICON_ON_COLOR_ALPHA,
  HOVER_LIFT_PX,
  HOVER_SHADOW,
  SOFT_FOCUS_RING,
} from './Chip.metrics';
import { softPair, type SoftPair } from './Chip.soft-ink';
import type { ChipProps, ChipWeight } from './Chip.types';
import { themeContrast } from '../../../tokens/contrast';
import { tintOf } from '../../../tokens/declared-role';
import { edgeOnSurfaces, washAway } from '../../../tokens/hold-contrast';
import { absoluteInk, shadowInk } from '../../../tokens/ink';
import { pageAround } from '../../../tokens/page-around';
import { solidRole } from '../../../tokens/palette-role';
import { OnPageTheme } from '../../../provider/PageTheme';
import { rem, rems, sxRem } from '../../../tokens/relative';
import type { Ground } from '../../../tokens/surface-theme';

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

interface ChipStyleArgs {
  variant: ChipProps['variant'];
  color?: ChipProps['color'];
  selected?: boolean;
  clickable?: boolean;
  disabled?: boolean;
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
}

/** The lift's shadow, per mode — the same numbers the native chip reads. */
const hoverShadow = (theme: Theme): string =>
  `0 ${rems(theme, HOVER_SHADOW.offsetY, HOVER_SHADOW.blur)} ${shadowInk(
    theme,
    theme.palette.mode === 'dark' ? HOVER_SHADOW.alphaDark : HOVER_SHADOW.alphaLight,
  )}`;

/**
 * Selection styling uses SEMANTIC palette tokens (not hardcoded rgba). A filled
 * selected chip keeps MUI's solid `color.main` + contrast text (clear active
 * state); an outlined selected chip gets a subtle theme-driven `action.selected`
 * tint so it reads as active without muddying the fill.
 */
/** The palette entry a colour paints with; `neutral` has none and takes the ink. */
const paletteKey = (color: NonNullable<ChipProps['color']>): 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning' | null => {
  if (color === 'neutral') return null;
  return color === 'danger' ? 'error' : color;
};

/** The ground of what a filled chip holds; null where it paints a wash, an outline or a neutral. */
export const chipGround = (theme: Theme, variant: ChipProps['variant'], color: NonNullable<ChipProps['color']>): Ground | null => {
  const key = variant === 'filled' ? paletteKey(color) : null;
  return key && { fills: [solidRole(theme, theme.palette[key]).main], typed: [tintOf(theme.palette[key])] };
};
const softOf = (theme: Theme, key: Exclude<ReturnType<typeof paletteKey>, null>): SoftPair => {
  const { light, dark } = theme.palette[key];
  return softPair(theme, theme.palette.mode === 'dark' ? light : dark, tintOf(theme.palette[key]));
};

/**
 * `soft`: the colour's tint for a ground, and for ink the step that reads on it:
 * the `dark` step in light mode, the `light` step in dark mode (FUT-4442). The
 * ground is a 14% tint over the page, so on a near-black page the ink has to be
 * lighter than `main`. `softPair` then moves that step until it reads at the theme's
 * `contrast.text` (light warning's `dark`, FUT-4464). The label, the icon and the
 * delete glyph all take it.
 */
const softStyles = (color: NonNullable<ChipProps['color']>): SxProps<Theme> => {
  const key = paletteKey(color);
  const ink = (theme: Theme): string => (key ? softOf(theme, key).ink : theme.palette.text.secondary);
  return {
    backgroundColor: (theme: Theme) => (key ? softOf(theme, key).rest : theme.palette.action.selected),
    color: ink,
    // A state is read at a glance: the label is set semibold.
    fontWeight: 600,
    '& .MuiChip-icon': { color: ink },
    '&.MuiChip-clickable:hover': {
      backgroundColor: (theme: Theme) => (key ? softOf(theme, key).hover : theme.palette.action.hover),
    },
    // `neutral` keeps MUI's glyph and focus exactly as they were.
    ...(key ? (accentedStates(key, ink) as object) : {}),
  };
};

/**
 * What only an accented soft chip changes (FUT-4442, FUT-4461). MUI paints the
 * delete glyph in `contrastText` at 0.7, near-black on a dark ground, so the glyph
 * takes the ink. Focus, in both modes: the chip keeps its resting ground (MUI's
 * `dark` step puts the ink at about 1:1 in light mode and sinks the light ink in
 * dark mode) and draws a ring in the ink, so focus shows without the ground.
 */
const accentedStates = (
  key: Exclude<ReturnType<typeof paletteKey>, null>,
  ink: (theme: Theme) => string,
): SxProps<Theme> => ({
  '& .MuiChip-deleteIcon': { color: ink, '&:hover': { color: ink } },
  '&.Mui-focusVisible': {
    backgroundColor: (theme: Theme) => softOf(theme, key).rest,
    outlineStyle: 'solid',
    outlineWidth: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.width),
    outlineColor: ink,
    outlineOffset: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.offset),
  },
});

/**
 * `filled`: MUI's own chip, except where the calculated pair ({@link solidRole}) differs from
 * the one MUI paints. A plain letter as the avatar takes the fill's ink, where MUI's grey read
 * under 3; only primary and secondary give the avatar a ground of its own, and on a
 * gradient Card that ground is the ink, since the `dark` of a role held there sank into its fill.
 */
const filledStyles = (color: NonNullable<ChipProps['color']>) => (theme: Theme): object => {
  const key = paletteKey(color);
  if (!key) return {};
  const painted = theme.palette[key];
  const { main, contrastText: ink, hover } = solidRole(theme, painted);
  const ownGround = key === 'primary' || key === 'secondary';
  return {
    ...(main !== painted.main && { backgroundColor: main }),
    ...(ownGround && theme.heldOn && { '& .MuiChip-avatar': { backgroundColor: ink, color: main } }),
    ...(!ownGround && { '& .MuiChip-avatar:not(.MuiAvatar-root)': { color: ink } }),
    ...(ink !== painted.contrastText && {
      color: ink,
      '& .MuiChip-deleteIcon': { color: alpha(ink, DELETE_ICON_ON_COLOR_ALPHA), '&:hover': { color: ink } },
    }),
    ...(hover !== painted.dark && {
      '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible, &.MuiChip-deletable.Mui-focusVisible': { backgroundColor: hover },
    }),
  };
};

/** Below `sm`, an acting chip is at least {@link CHIP_TAP_FLOOR_PX} tall; above it, its own height. */
const tapFloorSx = (theme: Theme): SxProps<Theme> => ({
  [theme.breakpoints.down('sm')]: { minHeight: rem(theme, CHIP_TAP_FLOOR_PX) },
});

/**
 * An outlined chip's dashed border: the colour's `main` at full strength (MUI's
 * outline is `main` at 0.7, under 3:1 for most colours on a light page), a
 * `neutral` chip's `text.secondary`. The native chip paints the same.
 */
const dashedOutlineSx = (color: NonNullable<ChipProps['color']>): SxProps<Theme> => {
  const key = paletteKey(color);
  return {
    borderStyle: 'dashed',
    borderColor: (theme: Theme) => (key ? theme.palette[key].main : theme.palette.text.secondary),
  };
};

/** An unaccented outline's hairline: MUI's own on the page, held at the theme's `nonText` on grounds that are not. */
const neutralLine = (theme: Theme): string | undefined => {
  const { grey, mode } = theme.palette;
  return theme.heldOn && edgeOnSurfaces(mode === 'dark' ? grey[700] : grey[400], theme.heldOn, absoluteInk(theme), themeContrast(theme).nonText);
};

/**
 * An unaccented chip hovered or focused on grounds that are not the page. MUI lays the palette's `selected` again at an
 * opacity of its own, which drops the share the theme calculated for these grounds, so the wash is calculated here.
 */
const neutralStates = (theme: Theme): object => {
  if (!theme.heldOn) return {};
  const { action, text } = theme.palette;
  const typed = (pageAround(theme) ?? theme).palette.action.selected;
  const washed = (opacity: number): object => {
    const { color, share } = washAway(text.primary, { color: typed, share: action.selectedOpacity + opacity }, theme, absoluteInk(theme));
    return { backgroundColor: alpha(color, share) };
  };
  return { '&.MuiChip-clickable:hover': washed(action.hoverOpacity), '&.Mui-focusVisible': washed(action.focusOpacity) };
};

/** The label's weight under `weight`; the native label reads the same numbers. */
const labelWeightSx = (weight: ChipWeight): SxProps<Theme> => ({ '& .MuiChip-label': { fontWeight: CHIP_LABEL_WEIGHTS[weight] } });

/** `labelSize`: the chip's type, set on the root as MUI sets its own 13px, so the label inherits it. */
const labelSizeSx = (px: number): SxProps<Theme> => ({ fontSize: (theme: Theme) => rem(theme, px) });

/**
 * `inline`: a pill in a running line. MUI's root is already `inline-flex`;
 * its fixed height gives way to the label's, the gap and the raise set it among
 * the words, and the side padding moves from the label to the pill. An
 * outlined one rings its label in the label's own ink, 2px wide.
 */
const inlineSx = (variant: ChipProps['variant'], color: NonNullable<ChipProps['color']>): SxProps<Theme> => {
  const key = paletteKey(color);
  return {
    height: 'auto',
    verticalAlign: (theme: Theme) => rem(theme, CHIP_INLINE.raise),
    marginLeft: (theme: Theme) => rem(theme, CHIP_INLINE.gap),
    borderRadius: (theme: Theme) => rem(theme, CHIP_INLINE.radius),
    paddingLeft: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
    paddingRight: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
    '& .MuiChip-label': { paddingLeft: 0, paddingRight: 0 },
    ...(variant === 'outlined' && {
      borderWidth: (theme: Theme) => rem(theme, CHIP_INLINE.borderWidth),
      borderColor: (theme: Theme) => (key ? theme.palette[key].main : theme.palette.text.primary),
    }),
  };
};

/** What the props add over the chip's look, in order: the dashed border last, over an inline ring. */
const chipExtras = (args: ChipStyleArgs): SxProps<Theme>[] => {
  const color = args.color ?? 'primary';
  const extras: [unknown, () => unknown][] = [
    [args.variant === 'filled', () => filledStyles(color)],
    [color === 'neutral' && args.variant !== 'outlined', () => neutralStates],
    [args.tapFloor && args.clickable, () => tapFloorSx],
    [args.weight, () => labelWeightSx(args.weight as ChipWeight)],
    [args.labelSize !== undefined, () => labelSizeSx(args.labelSize as number)],
    [args.inline, () => inlineSx(args.variant, color)],
    [args.dashed && args.variant === 'outlined', () => dashedOutlineSx(color)],
  ];
  return extras.filter(([on]) => Boolean(on)).map(([, sx]) => sx()) as SxProps<Theme>[];
};

export const chipStyles = (args: ChipStyleArgs): SxProps<Theme> => {
  const extras = chipExtras(args);
  return extras.length === 0 ? chipLook(args) : ([chipLook(args), ...extras] as SxProps<Theme>);
};

const chipLook = ({
  variant,
  color = 'primary',
  selected,
  clickable,
  disabled,
}: ChipStyleArgs): SxProps<Theme> => {
  const lifts = clickable && !disabled;

  return {
    ...(variant === 'soft' ? (softStyles(color) as object) : {}),
    // Enhanced styling for outlined variant
    ...(variant === 'outlined' && {
      borderWidth: '1px',
      borderStyle: 'solid',
      backgroundColor: 'transparent',
      ...(color === 'neutral' && { borderColor: neutralLine }),
    }),
    ...(selected &&
      variant === 'outlined' && {
        backgroundColor: (theme: Theme) => theme.palette.action.selected,
      }),
    '&:hover': {
      ...(lifts && {
        transform: (theme: Theme) => `translateY(${rem(theme, -HOVER_LIFT_PX)})`,
        boxShadow: (theme: Theme) => hoverShadow(theme),
      }),
    },
    '&:active': {
      ...(lifts && {
        transform: 'translateY(0px)',
      }),
    },
    // Its own selector: a soft chip's `& .MuiChip-deleteIcon` key above sets the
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
    transition: `all ${CHIP_TRANSITION_MS / 1000}s ${CHIP_TRANSITION_EASING}`,
  };
};

/** The icon on the chip's fill, still the element MUI hands its class to. */
const IconOnFill = ({ icon, ground, ...given }: { icon: ReactElement; ground: Ground | null }): ReactElement => (
  <OnPageTheme paper={false} fill={ground}>{React.cloneElement(icon, given)}</OnPageTheme>
);

export const iconWithTestId = (
  icon: ChipProps['icon'],
  testId: string,
  ground: Ground | null,
): ReactElement | undefined =>
  icon && React.isValidElement(icon)
    ? <IconOnFill {...(icon.props as object)} {...{ 'data-testid': testId }} icon={icon as ReactElement} ground={ground} />
    : undefined;
