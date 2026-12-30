import Avatar from '@mui/material/Avatar/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import type { KeyboardEvent, ReactElement } from 'react';
import React from 'react';

import { chipKeyAction, type ChipKeyArgs } from './Chip.helpers';
import { alpha, darken } from '@mui/material/styles/index.js';

import {
  CHIP_INLINE,
  CHIP_LABEL_WEIGHTS,
  CHIP_DELETE_TARGET_PX,
  CHIP_TAP_FLOOR_PX,
  CHIP_DELETE_FOCUS_RING,
  CHIP_FOCUS_RING,
  CHIP_SIZES,
  CHIP_TRANSITION_EASING,
  CHIP_TRANSITION_MS,
  CHIP_TRANSITION_PROPERTIES,
  CHIP_RADIUS,
  CHIP_WRAP_PADDING_Y,
  HOVER_LIFT_PX,
  HOVER_SHADOW,
  SOFT_FOCUS_RING,
  SOFT_GROUND_ALPHA,
  SOFT_HOVER_ALPHA,
  SOFT_WARNING_LIGHT_DARKEN,
  type ChipMuiSize,
} from './Chip.metrics';
import type { ChipProps, ChipWeight } from './Chip.types';
import { inkOnWash } from './Chip.ink';
import { absoluteInk, shadowInk } from '../../../tokens/ink';
import { pageGrounds } from '../../../tokens/page-grounds';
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

interface ChipStyleArgs {
  variant: ChipProps['variant'];
  color?: ChipProps['color'];
  selected?: boolean;
  clickable?: boolean;
  disabled?: boolean;
  /** Which of MUI's two heights the chip has. */
  muiSize?: ChipMuiSize;
  /** Floor an acting chip at 40px tall below `sm` (`tapFloor`). */
  tapFloor?: boolean;
  /** The label's weight (`weight`). */
  weight?: ChipWeight;
  /** The label's type size in design px (`labelSize`). */
  labelSize?: number;
  /** Break a label that does not fit onto more lines (`wrapLabel`). */
  wrapLabel?: boolean;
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

/** The wash each state of a soft chip lays on the page; an accented chip keeps its resting one in focus. */
const softWashes = (theme: Theme, key: ReturnType<typeof paletteKey>): { rest: string; hover: string; focus: string } => {
  if (key) {
    const rest = alpha(theme.palette[key].main, SOFT_GROUND_ALPHA);
    return { rest, hover: alpha(theme.palette[key].main, SOFT_HOVER_ALPHA), focus: rest };
  }
  const { selected, hover, selectedOpacity, focusOpacity } = theme.palette.action;
  // MUI's own focus ground, which a neutral chip keeps.
  return { rest: selected, hover, focus: alpha(selected, selectedOpacity + focusOpacity) };
};

/** The step of the colour a soft chip writes in, before it is held on its ground. */
const softStep = (theme: Theme, key: ReturnType<typeof paletteKey>): string => {
  if (!key) return theme.palette.text.secondary;
  if (theme.palette.mode === 'dark') return theme.palette[key].light;
  // Warning's `dark` step is too light for its own tint (FUT-4464).
  return key === 'warning' ? darken(theme.palette.warning.dark, SOFT_WARNING_LIGHT_DARKEN) : theme.palette[key].dark;
};

/**
 * `soft`: the colour's tint for a ground, and for ink the step that reads on it:
 * the `dark` step in light mode, the `light` step in dark mode (FUT-4442). The
 * ground is a 14% tint over the page, so on a near-black page the ink has to be
 * lighter than `main`; `dark` there is 2.6 to 3.9:1, `light` clears 4.5:1. In
 * light mode warning's `dark` is 3.25:1 on its tint, so it is darkened by
 * `SOFT_WARNING_LIGHT_DARKEN` (4.77:1, FUT-4464). The label, the icon and the
 * delete glyph all take it.
 *
 * Those steps were measured on MUI's default palettes, at rest. On a host's own
 * palette, and on the stronger hover tint, the step is moved until it holds
 * 4.5:1 on the ground that state paints; one that holds is untouched (FUT-7781:
 * a picked success chip read 4.32:1 under the pointer in a dark theme).
 */
const softStyles = (color: NonNullable<ChipProps['color']>): SxProps<Theme> => {
  const key = paletteKey(color);
  const wash = (state: SoftState) => (theme: Theme) => softWashes(theme, key)[state];
  const ink = (state: SoftState) => (theme: Theme) =>
    inkOnWash(theme, softStep(theme, key), wash(state)(theme), () => pageGrounds(theme), absoluteInk(theme));
  return {
    backgroundColor: wash('rest'),
    color: ink('rest'),
    // A state is read at a glance: the label is set semibold.
    fontWeight: 600,
    '& .MuiChip-icon': { color: ink('rest') },
    '&.MuiChip-clickable:hover': {
      backgroundColor: wash('hover'),
      color: ink('hover'),
      '& .MuiChip-icon': { color: ink('hover') },
      ...(key && { '& .MuiChip-deleteIcon': { color: ink('hover') } }),
    },
    // `neutral` keeps MUI's glyph and focus ground exactly as they were.
    ...(key
      ? (accentedStates(wash('focus'), ink('focus')) as object)
      : { '&.Mui-focusVisible': { color: ink('focus'), '& .MuiChip-icon': { color: ink('focus') } } }),
  };
};

type SoftState = keyof ReturnType<typeof softWashes>;

/**
 * What only an accented soft chip changes (FUT-4442, FUT-4461). MUI paints the
 * delete glyph in `contrastText` at 0.7, near-black on a dark ground, so the glyph
 * takes the ink. Focus, in both modes: the chip keeps its resting ground (MUI's
 * `dark` step puts the ink at about 1:1 in light mode and sinks the light ink in
 * dark mode) and draws a ring in the ink, so focus shows without the ground.
 */
const accentedStates = (ground: (theme: Theme) => string, ink: (theme: Theme) => string): SxProps<Theme> => ({
  '& .MuiChip-deleteIcon': { color: ink, '&:hover': { color: ink } },
  '&.Mui-focusVisible': {
    backgroundColor: ground,
    outlineStyle: 'solid',
    outlineWidth: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.width),
    outlineColor: ink,
    outlineOffset: (theme: Theme) => rem(theme, SOFT_FOCUS_RING.offset),
  },
});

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
const focusRingSx: SxProps<Theme> = {
  '&.Mui-focusVisible': {
    outlineStyle: 'solid',
    outlineWidth: (theme: Theme) => rem(theme, CHIP_FOCUS_RING.width),
    outlineColor: (theme: Theme) => theme.palette.text.primary,
    outlineOffset: (theme: Theme) => rem(theme, CHIP_FOCUS_RING.offset),
    boxShadow: (theme: Theme) => `0 0 0 ${rem(theme, CHIP_FOCUS_RING.halo)} ${theme.palette.background.paper}`,
  },
};

/**
 * Whether a chip draws {@link focusRingSx}: every chip whose root takes focus, a
 * clickable one or a deletable one (MUI makes an `onDelete` root a tab stop), but
 * not a disabled one, and not an accented soft chip, which keeps its own ring.
 */
const drawsFocusRing = (args: ChipStyleArgs): boolean =>
  !args.disabled &&
  (Boolean(args.clickable) || Boolean(args.deletes)) &&
  !(args.variant === 'soft' && paletteKey(args.color ?? 'primary') !== null);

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

/** The label's weight under `weight`; the native label reads the same numbers. */
const labelWeightSx = (weight: ChipWeight): SxProps<Theme> => ({ '& .MuiChip-label': { fontWeight: CHIP_LABEL_WEIGHTS[weight] } });

/** `labelSize`: the chip's type, set on the root as MUI sets its own 13px, so the label inherits it. */
const labelSizeSx = (px: number): SxProps<Theme> => ({ fontSize: (theme: Theme) => rem(theme, px) });

/**
 * `wrapLabel`: the label takes more lines and the pill grows with it, never
 * under the height it has with one. An `inline` pill is as tall as its label already.
 */
const wrapLabelSx = (args: ChipStyleArgs): SxProps<Theme> => ({
  height: 'auto',
  ...(!args.inline && { minHeight: (theme: Theme) => rem(theme, CHIP_SIZES[args.muiSize ?? 'medium'].height) }),
  '& .MuiChip-label': {
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
    paddingTop: (theme: Theme) => rem(theme, CHIP_WRAP_PADDING_Y),
    paddingBottom: (theme: Theme) => rem(theme, CHIP_WRAP_PADDING_Y),
  },
});

/**
 * `inline`: a pill in a running line. MUI's root is already `inline-flex`;
 * its fixed height gives way to the label's, the gap and the raise set it among
 * the words, and the side padding moves from the label to the pill. An
 * outlined one rings its label in the label's own ink, 2px wide. One that
 * `wraps` keeps the chip's own corners, clear of its first and last lines.
 */
const inlineSx = (variant: ChipProps['variant'], color: NonNullable<ChipProps['color']>, wraps: boolean): SxProps<Theme> => {
  const key = paletteKey(color);
  return {
    height: 'auto',
    verticalAlign: (theme: Theme) => rem(theme, CHIP_INLINE.raise),
    marginLeft: (theme: Theme) => rem(theme, CHIP_INLINE.gap),
    borderRadius: (theme: Theme) => rem(theme, wraps ? CHIP_RADIUS : CHIP_INLINE.radius),
    paddingLeft: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
    paddingRight: (theme: Theme) => rem(theme, CHIP_INLINE.paddingX),
    '& .MuiChip-label': { paddingLeft: 0, paddingRight: 0 },
    ...(variant === 'outlined' && {
      borderWidth: (theme: Theme) => rem(theme, CHIP_INLINE.borderWidth),
      borderColor: (theme: Theme) => (key ? theme.palette[key].main : theme.palette.text.primary),
    }),
  };
};

/** What the props add over the chip's look, in order: the dashed border over an inline ring, the focus ring last. */
const chipExtras = (args: ChipStyleArgs): SxProps<Theme>[] => {
  const color = args.color ?? 'primary';
  const extras: [unknown, () => unknown][] = [
    // Before the tap floor, whose taller minimum has to win.
    [args.wrapLabel, () => wrapLabelSx(args)],
    [args.tapFloor && args.clickable, () => tapFloorSx],
    [args.weight, () => labelWeightSx(args.weight as ChipWeight)],
    [args.labelSize !== undefined, () => labelSizeSx(args.labelSize as number)],
    [args.inline, () => inlineSx(args.variant, color, Boolean(args.wrapLabel))],
    [args.dashed && args.variant === 'outlined', () => dashedOutlineSx(color)],
    [drawsFocusRing(args), () => focusRingSx],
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
