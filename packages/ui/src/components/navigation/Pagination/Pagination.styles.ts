import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import {
  DEFAULT_ITEM_RADIUS,
  DOT_ALPHA,
  DOT_SELECTED_SCALE,
  DOT_SIDE,
  MINIMAL_ITEM_PADDING,
  MINIMAL_ITEM_RADIUS,
  MINIMAL_SELECTED,
  MUI_PAGINATION_ITEM,
  PAGINATION_ITEM_SIZE,
  PAGINATION_WEIGHT,
  paginationGap,
  POINTER_WASH,
  ROUNDED_SIDE,
  scaleFor,
  SELECTED_LIFT,
  type PaginationItemSize,
  type SelectedLift,
} from './Pagination.metrics';
import { tintOf } from '../../../tokens/declared-role';
import { modeInk } from '../../../tokens/ink';
import { solidRole } from '../../../tokens/palette-role';
import { rem, rems } from '../../../tokens/relative';
import { faintInk } from '../../../tokens/faint-mark';

const itemSize = ({ fontSize, side, padding }: PaginationItemSize) => (theme: Theme): CSSObject => ({
  fontSize: rem(theme, fontSize),
  minWidth: rem(theme, side),
  height: rem(theme, side),
  padding: theme.spacing(padding.y, padding.x) });

const ITEM_SIZE_STYLES: Record<string, (theme: Theme) => CSSObject> = {
  sm: itemSize(PAGINATION_ITEM_SIZE.sm),
  lg: itemSize(PAGINATION_ITEM_SIZE.lg) };

const selectedShadow = (theme: Theme, { offsetY, blur, alpha: strength }: SelectedLift): string =>
  `0 ${rems(theme, offsetY, blur)} ${alpha(theme.palette.primary.main, strength)}`;

/** The selected page's fill, the ink on it, and the fill under the pointer. */
const selectedFill = (theme: Theme) => solidRole(theme, theme.palette.primary);

/**
 * A selected page under keyboard focus keeps its fill: MUI's grey focus wash
 * took the ground from under the fill's ink. The focus shows as a ring instead.
 */
const focusedFill = (theme: Theme): CSSObject => ({
  '&.Mui-focusVisible': {
    backgroundColor: selectedFill(theme).main,
    outline: `${rem(theme, 2)} solid ${theme.palette.primary.main}`,
    outlineOffset: rem(theme, 2) } });

// One variant applies at a time, so a lookup replaces the mutually exclusive
// spreads.
const ITEM_VARIANTS: Record<string, (theme: Theme, customSize?: string) => CSSObject> = {
  default: (theme, _customSize) => ({
      borderRadius: theme.spacing(DEFAULT_ITEM_RADIUS),
      '&:hover': {
        backgroundColor: faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH.default)),
        transform: `translateY(${rem(theme, -1)})`,
        boxShadow: `0 ${rems(theme, 2, 8)} ${alpha(theme.palette.primary.main, 0.15)}` },
      '&.Mui-selected': {
        backgroundColor: selectedFill(theme).main,
        color: selectedFill(theme).contrastText,
        ...focusedFill(theme),
        boxShadow: selectedShadow(theme, SELECTED_LIFT.default),
        '&:hover': {
          backgroundColor: selectedFill(theme).hover,
          transform: `translateY(${rem(theme, -2)})` } } }),
  rounded: (theme, customSize) => ({
      borderRadius: '50%',
      minWidth: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      width: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      '&:hover': {
        backgroundColor: faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH.rounded)),
        transform: 'scale(1.1)',
        boxShadow: `0 ${rems(theme, 4, 16)} ${alpha(theme.palette.primary.main, 0.2)}` },
      '&.Mui-selected': {
        backgroundColor: selectedFill(theme).main,
        color: selectedFill(theme).contrastText,
        ...focusedFill(theme),
        transform: `scale(${SELECTED_LIFT.rounded.scale})`,
        boxShadow: selectedShadow(theme, SELECTED_LIFT.rounded),
        '&:hover': {
          backgroundColor: selectedFill(theme).hover,
          transform: 'scale(1.15)' } } }),
  dots: (theme, customSize) => ({
      borderRadius: '50%',
      minWidth: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      width: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      height: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      fontSize: 0,
      backgroundColor: faintInk(theme, ({ text }) => alpha(text.secondary, DOT_ALPHA)),
      '&:hover': {
        backgroundColor: faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH.dots)),
        transform: 'scale(1.3)' },
      '&.Mui-selected': {
        backgroundColor: selectedFill(theme).main,
        transform: `scale(${DOT_SELECTED_SCALE})`,
        '&:hover': {
          backgroundColor: selectedFill(theme).hover,
          transform: 'scale(1.4)' } },
      '&.MuiPaginationItem-previousNext, &.MuiPaginationItem-firstLast': {
        display: 'none' } }),
  minimal: (theme, _customSize) => ({
      borderRadius: theme.spacing(MINIMAL_ITEM_RADIUS),
      backgroundColor: 'transparent',
      color: theme.palette.text.secondary,
      padding: theme.spacing(MINIMAL_ITEM_PADDING.y, MINIMAL_ITEM_PADDING.x),
      '&:hover': {
        backgroundColor: faintInk(theme, (palette) => alpha(tintOf(palette.primary), POINTER_WASH.minimal)),
        color: theme.palette.primary.main },
      '&.Mui-selected': {
        backgroundColor: 'transparent',
        color: theme.palette.primary.main,
        fontWeight: MINIMAL_SELECTED.weight,
        position: 'relative',
        '&::after': {
          content: '""',
          position: 'absolute',
          bottom: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: MINIMAL_SELECTED.line.width,
          height: rem(theme, MINIMAL_SELECTED.line.height),
          backgroundColor: theme.palette.primary.main,
          borderRadius: rem(theme, MINIMAL_SELECTED.line.radius) } } }) };

const itemSizeStyles = (theme: Theme, customSize?: string): CSSObject =>
  customSize ? (ITEM_SIZE_STYLES[customSize]?.(theme) ?? {}) : {};

const itemVariantStyles = (theme: Theme, customVariant?: string, customSize?: string): CSSObject =>
  customVariant ? (ITEM_VARIANTS[customVariant]?.(theme, customSize) ?? {}) : {};

/** MUI's outlined line, written only where a surface around leaves it fainter than on the page. */
const heldEdge = (theme: Theme): CSSObject => {
  const typed = alpha(modeInk(theme), MUI_PAGINATION_ITEM.borderAlpha);
  const edge = faintInk(theme, () => typed);
  return edge === typed ? {} : { '& .MuiPaginationItem-outlined:not(.Mui-selected)': { border: `1px solid ${edge}` } };
};

// The pagination list's own styling, lifted out so the styled() callback is a
// single spread.
export const paginationStyles = ({
  theme,
  customVariant,
  customSize }: {
  theme: Theme;
  customVariant?: string;
  customSize?: string;
}): CSSObject => ({
  '& .MuiPagination-ul': {
    gap: theme.spacing(paginationGap(customVariant)) },

  '& .MuiPaginationItem-root': {
    ...itemSizeStyles(theme, customSize),
    ...itemVariantStyles(theme, customVariant, customSize),
    transition: 'all 0.2s ease',
    fontWeight: PAGINATION_WEIGHT,
  },
  ...heldEdge(theme),

  // Hide ellipsis for dots variant
  ...(customVariant === 'dots' && {
    '& .MuiPaginationItem-ellipsis': {
      display: 'none' } }) });
