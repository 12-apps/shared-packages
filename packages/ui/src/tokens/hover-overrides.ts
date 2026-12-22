import type { Components, CSSObject, PaletteColor, Theme } from '@mui/material/styles/index.js';

import { themeHoverFill } from './contrast';

/** What MUI hands a theme variant's `props` matcher: the component's own props, read loosely. */
interface PaintProps {
  color?: string;
  variant?: string;
  selected?: boolean;
}

/** The palette role `color` names, when it is one (`default`, `inherit` and `standard` are not). */
const roleOf = (theme: Theme, color: string | undefined): PaletteColor | undefined => {
  const role = (theme.palette as unknown as Record<string, unknown>)[color ?? ''];
  return typeof role === 'object' && role !== null && 'contrastText' in role ? (role as PaletteColor) : undefined;
};

/** `paint(fill)` for the role's hover; nothing where it is the `dark` MUI already paints. */
const onHoverFill = (theme: Theme, color: string | undefined, paint: (fill: string) => CSSObject): CSSObject => {
  const role = roleOf(theme, color);
  if (!role) return {};
  const fill = themeHoverFill(theme, role);
  return fill === role.dark ? {} : paint(fill);
};

type VariantStyle = (args: { theme: Theme; ownerState?: PaintProps } & PaintProps) => CSSObject;

/** MUI types `props` per component; the matcher reads only {@link PaintProps}, which all four share. */
const variant = (matches: (props: PaintProps) => boolean, paint: (color: string | undefined) => (fill: string) => CSSObject) => {
  const style: VariantStyle = ({ theme, ownerState, ...props }) => {
    const color = ownerState?.color ?? props.color;
    return onHoverFill(theme, color, paint(color));
  };
  return { props: matches, style };
};

/** MUI types a component's variants per component; the entries of this file share one shape. */
const variants = (...entries: Array<ReturnType<typeof variant>>) => entries as never;

const capital = (color: string | undefined): string => (color ? color.charAt(0).toUpperCase() + color.slice(1) : '');

const OVERRIDES: Components<Theme> = {
  MuiButton: {
    variants: variants(
      variant(
        ({ variant: look }) => look === 'contained',
        () => (fill) => ({ '@media (hover: hover)': { '&:hover': { '--variant-containedBg': fill } } }),
      ),
    ),
  },
  MuiFab: {
    variants: variants(
      variant(
        () => true,
        () => (fill) => ({ '@media (hover: hover)': { '&:hover': { backgroundColor: fill } } }),
      ),
    ),
  },
  MuiChip: {
    variants: variants(
      variant(
        ({ variant: look }) => look !== 'outlined',
        () => (fill) => ({
          '&.MuiChip-clickable:hover, &.MuiChip-clickable.Mui-focusVisible, &.MuiChip-deletable.Mui-focusVisible': {
            backgroundColor: fill,
          },
        }),
      ),
      // An avatar rests on `dark` under `contrastText` in every look of the chip, but MUI states
      // that pair for these two roles only: any other avatar keeps MUI's grey ink, so it gets no fill.
      variant(
        ({ color }) => color === 'primary' || color === 'secondary',
        (color) => (fill) => ({ [`& .MuiChip-avatarColor${capital(color)}`]: { backgroundColor: fill } }),
      ),
    ),
  },
  MuiPaginationItem: {
    variants: variants(
      variant(
        ({ variant: look }) => look !== 'outlined',
        () => (fill) => ({
          '@media (hover: hover)': { '&.Mui-selected:hover': { backgroundColor: fill } },
          '&.Mui-selected.Mui-focusVisible': { backgroundColor: fill },
        }),
      ),
    ),
  },
};

/**
 * MUI'S OWN SOLIDS HOVER ON `hover`, NOT ON `dark` (FUT-8028). `Button`,
 * `Fab`, `Chip` and `PaginationItem` paint `palette[color].dark` under
 * `contrastText` by themselves, so a host's plain `<Button variant="contained">`
 * would lose the ratio the theme declares the moment it is hovered. Theme
 * `variants`, so they sit beside a host's `styleOverrides` instead of replacing
 * them, and they emit nothing for a role whose `dark` holds.
 */
export const hoverFillOverrides = (): Components<Theme> => OVERRIDES;
