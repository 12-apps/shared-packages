import type { Components, CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';

import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import { tintOf } from './declared-role';
import { worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { onGrounds, solidRole } from './palette-role';

/** What MUI hands a theme variant's `props` matcher: the component's own props, read loosely. */
interface PaintProps {
  color?: string;
  variant?: string;
}

/** An Alert names its role by `severity` where no `color` is given. */
interface AlertProps extends PaintProps {
  severity?: string;
}

/** The palette role `color` names, when it is one (`default`, `inherit` and `standard` are not). */
const roleOf = (theme: Theme, color: string | undefined): PaletteColor | undefined => {
  const role = (theme.palette as unknown as Record<string, unknown>)[color ?? ''];
  return typeof role === 'object' && role !== null && 'contrastText' in role ? (role as PaletteColor) : undefined;
};

/** The solid of `role` on what is behind it: the stops of a gradient Card, else the page. */
const solidOf = (theme: Theme, color: string | undefined, role: PaletteColor) => {
  const held = onGrounds(theme);
  return solidRole(held, roleOf(held, color) ?? role);
};

type Paint = (fill: string, ink: string) => CSSObject;

/** `paint(fill)` for the role's hover; nothing where it is the `dark` MUI already paints. */
const onHoverFill = (theme: Theme, color: string | undefined, paint: Paint): CSSObject => {
  const role = roleOf(theme, color);
  if (!role) return {};
  const { hover, contrastText } = solidOf(theme, color, role);
  return hover === role.dark ? {} : paint(hover, contrastText);
};

/** `paint(fill)` for a role at rest that {@link solidRole} does not paint as the palette states it. */
const onRestFill = (theme: Theme, color: string | undefined, paint: Paint): CSSObject => {
  const role = roleOf(theme, color);
  if (!role) return {};
  const { main, contrastText } = solidOf(theme, color, role);
  return main === role.main && contrastText === role.contrastText ? {} : paint(main, contrastText);
};

type VariantStyle = (args: { theme: Theme; ownerState?: PaintProps } & PaintProps) => CSSObject;

/** MUI types `props` per component; the matcher reads only {@link PaintProps}, which all four share. */
const variant = (matches: (props: PaintProps) => boolean, paint: (color: string | undefined) => Paint, on = onHoverFill) => {
  const style: VariantStyle = ({ theme, ownerState, ...props }) => {
    const color = ownerState?.color ?? props.color;
    return on(theme, color, paint(color));
  };
  return { props: matches, style };
};

const atRest = (matches: (props: PaintProps) => boolean, css: Paint) => variant(matches, () => css, onRestFill);
const filled = (fill: string): CSSObject => ({ backgroundColor: fill });
const inked: Paint = (fill, ink) => ({ ...filled(fill), color: ink });
/** On a touch screen MUI writes the rest fill again, under `:hover`. */
const filledOnTouch: Paint = (fill, ink) => ({ ...inked(fill, ink), '@media (hover: none)': { '&:hover': filled(fill) } });

/** MUI types a component's variants per component; the entries of this file share one shape. */
const variants = (...entries: Array<ReturnType<typeof variant>>) => entries as never;

const capital = (color: string | undefined): string => (color ? color.charAt(0).toUpperCase() + color.slice(1) : '');

/** MUI's wash of a selected row, laid from the brand as typed; nothing where the theme did not move it. */
const selectedWash = (theme: Theme, css: (wash: (extra?: number) => CSSObject) => CSSObject): CSSObject => {
  const { primary, action } = theme.palette;
  const tint = tintOf(primary);
  return tint === primary.main ? {} : css((extra = 0) => filled(alpha(tint, action.selectedOpacity + extra)));
};
/** `onTouch`: a menu row and a list row drop the hover's wash on a touch screen; a table row does not. */
const selectedRow = (onTouch: boolean) => ({
  variants: [{ props: () => true, style: ({ theme }: { theme: Theme }) => selectedWash(theme, (wash) => ({
    '&.Mui-selected': {
      ...wash(),
      '&.Mui-focusVisible': wash(theme.palette.action.focusOpacity),
      '&:hover': { ...wash(theme.palette.action.hoverOpacity), ...(onTouch && { '@media (hover: none)': wash() }) },
    },
  })) }] as never,
});

/**
 * A filled Alert in dark mode lies on `dark`, but MUI chooses its ink against `main`, and a `main` moved to hold its
 * own pair can ask for the other end. The ink stays MUI's where it reads on the fill painted, else the end that reads better.
 */
const alertInk = ({ theme, ownerState = {}, ...props }: { theme: Theme; ownerState?: AlertProps } & AlertProps): CSSObject => {
  const role = roleOf(theme, ownerState.color ?? props.color ?? ownerState.severity ?? props.severity ?? 'success');
  if (!role || theme.palette.mode !== 'dark') return {};
  const { text } = resolveContrast(theme.contrast);
  const { white, black } = { ...ABSOLUTE_INK, ...theme.palette.common };
  const typed = theme.palette.getContrastText(role.main);
  const reads = (ink: string): number => worstRatio(ink, [role.dark], text);
  return reads(typed) >= text ? {} : { color: [white, black].reduce((best, end) => (reads(end) > reads(best) ? end : best), typed) };
};

const OVERRIDES: Components<Theme> = {
  MuiAlert: { variants: [{ props: ({ variant: look }: PaintProps) => look === 'filled', style: alertInk }] as never },
  MuiMenuItem: selectedRow(true),
  MuiListItemButton: selectedRow(true),
  MuiTableRow: selectedRow(false),
  MuiAutocomplete: {
    styleOverrides: {
      listbox: ({ theme }) => selectedWash(theme, (wash) => ({
        '& .MuiAutocomplete-option[aria-selected="true"]': {
          ...wash(),
          '&.Mui-focused': { ...wash(theme.palette.action.hoverOpacity), '@media (hover: none)': filled(theme.palette.action.selected) },
          '&.Mui-focusVisible': wash(theme.palette.action.focusOpacity),
        },
      })),
    },
  },
  MuiButton: {
    variants: variants(
      atRest(({ variant: look }) => look === 'contained', (fill, ink) => ({ '--variant-containedBg': fill, '--variant-containedColor': ink })),
      variant(({ variant: look }) => look === 'contained', () => (fill) => ({ '@media (hover: hover)': { '&:hover': { '--variant-containedBg': fill } } })),
    ),
  },
  MuiFab: {
    variants: variants(
      atRest(() => true, filledOnTouch),
      variant(() => true, () => (fill) => ({ '@media (hover: hover)': { '&:hover': filled(fill) } })),
    ),
  },
  MuiChip: {
    variants: variants(
      atRest(({ variant: look }) => look !== 'outlined', (fill, ink) => ({
        ...inked(fill, ink),
        '& .MuiChip-deleteIcon': { color: alpha(ink, 0.7), '&:hover, &:active': { color: ink } },
      })),
      variant(({ variant: look }) => look !== 'outlined', () => (fill) => ({
        '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible, &.MuiChip-deletable.Mui-focusVisible': { backgroundColor: fill },
      })),
      // An avatar rests on `dark` under `contrastText` in every look of the chip, but MUI states
      // that pair for these two roles only: any other avatar keeps MUI's grey ink, so it gets no fill.
      variant(({ color }) => color === 'primary' || color === 'secondary', (color) => (fill, ink) => ({
        [`& .MuiChip-avatarColor${capital(color)}`]: inked(fill, ink),
      })),
    ),
  },
  MuiPaginationItem: {
    variants: variants(
      atRest(({ variant: look }) => look !== 'outlined', (fill, ink) => ({ '&.Mui-selected': filledOnTouch(fill, ink) })),
      variant(({ variant: look }) => look !== 'outlined', () => (fill) => ({
        '@media (hover: hover)': { '&.Mui-selected:hover': { backgroundColor: fill } },
        '&.Mui-selected.Mui-focusVisible': { backgroundColor: fill },
      })),
    ),
  },
};

/**
 * MUI'S OWN SOLIDS HOVER ON `hover`, NOT ON `dark` (FUT-8028). `Button`,
 * `Fab`, `Chip` and `PaginationItem` paint `palette[color].dark` under
 * `contrastText` by themselves, so a host's plain `<Button variant="contained">`
 * would lose the ratio the theme declares the moment it is hovered. Theme
 * `variants`, so they sit beside a host's `styleOverrides` instead of replacing
 * them, and they emit nothing for a role whose `dark` holds. A see-through role rests on the
 * solid colour it shows on paper, under the ink chosen with it: on a glass dialog the ground
 * showed through and the label read 4.80, then 4.37. MUI also washes a selected row in `main`: that
 * wash is laid from the brand as typed, or muted text on it would read lower than before `main` moved.
 * A filled Alert's ink is read on the fill it paints ({@link alertInk}).
 */
export const hoverFillOverrides = (): Components<Theme> => OVERRIDES;
