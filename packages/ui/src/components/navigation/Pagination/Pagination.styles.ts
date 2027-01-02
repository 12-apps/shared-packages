import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import type { PaginationColor, PaginationVariant } from './Pagination.base';
import {
  DEFAULT_ITEM_RADIUS,
  DOT_SELECTED_SCALE,
  DOT_SIDE,
  MINIMAL_ITEM_PADDING,
  MINIMAL_ITEM_RADIUS,
  MINIMAL_SELECTED,
  PAGINATION_ITEM_SIZE,
  PAGINATION_WEIGHT,
  paginationGap,
  ROUNDED_SIDE,
  scaleFor,
  SELECTED_LIFT,
  type PaginationItemSize,
  type SelectedLift,
} from './Pagination.metrics';
import { paginationPaint } from './Pagination.paint';
import { rem, rems } from '../../../tokens/relative';
import { focusRingStyles } from '../../form/Button/Button.focus';
import { pressMarkStyles } from '../../form/Button/Button.ripple';
import { plainButtonPress } from '../../form/Button/Button.styles';

const itemSize = ({ fontSize, side, padding }: PaginationItemSize) => (theme: Theme): CSSObject => ({
  fontSize: rem(theme, fontSize),
  minWidth: rem(theme, side),
  height: rem(theme, side),
  padding: theme.spacing(padding.y, padding.x) });

const ITEM_SIZE_STYLES: Record<string, (theme: Theme) => CSSObject> = {
  sm: itemSize(PAGINATION_ITEM_SIZE.sm),
  lg: itemSize(PAGINATION_ITEM_SIZE.lg) };

/** What the styled list is told of the control it draws. */
export interface PaginationLook {
  customVariant?: PaginationVariant;
  customSize?: string;
  customColor?: PaginationColor;
}

type Paint = ReturnType<typeof paginationPaint>;

const selectedShadow = (theme: Theme, paint: Paint, { offsetY, blur, alpha }: SelectedLift): string =>
  `0 ${rems(theme, offsetY, blur)} ${paint.glow(alpha)}`;

/** The selected page: its fill, the ink on it, and its fill under the keyboard's focus. */
const selectedGround = ({ current, focus }: Paint): CSSObject => ({
  backgroundColor: current.fill,
  color: current.ink,
  '&:where(.Mui-focusVisible)': { backgroundColor: focus.ground } });

/** The ring of the library's `Button`. */
const pageRing = (theme: Theme): CSSObject => focusRingStyles(theme, 'solid')['&&:focus-visible'] as CSSObject;

/** The halo of the keyboard's ring, over the shadow of a page that is lifted. */
const haloStyles = (theme: Theme): CSSObject => {
  const { boxShadow, transition } = pageRing(theme);
  return { '&:hover:where(:focus-visible), &.Mui-selected:where(:focus-visible)': { boxShadow }, '&:where(:focus-visible)': { transition } };
};

/**
 * The colours of one item that MUI states on the item's OWN class, each at the weight MUI's has there (FUT-8234): what a screen
 * writes round the control for `.MuiPaginationItem-root` paints a page as it did while MUI's rules painted it. `:where()` weighs nothing.
 */
const ownInk = (variant: PaginationVariant, selected: boolean, { idle, current, focus, edge }: Paint): CSSObject => {
  const filled = variant === 'default' || variant === 'rounded';
  if (selected) {
    return {
      ...(filled && { '&.Mui-selected': { borderColor: edge } }),
      '&.Mui-selected.Mui-focusVisible': { backgroundColor: variant === 'dots' ? current.fill : focus.ground },
      ...(variant === 'minimal' && { '&.Mui-selected:hover': { backgroundColor: idle.wash } }) };
  }
  return {
    '&.Mui-focusVisible': { backgroundColor: variant === 'dots' ? idle.ground : idle.focus.ground },
    ...(filled && { color: idle.ink, '&:where(.Mui-focusVisible)': { color: idle.focus.ink }, '&:where(:hover)': { color: idle.washInk } }) };
};

/**
 * One item in its inks, and under a press and under the keyboard as the library's `Button` (FUT-8234): MUI's ripple is the
 * number's own ink over the number. On a fill it is laid under the number, away from its ink; anywhere else it is a ring inside
 * the edge, and the page keeps the look it has. A dot has no number, and keeps MUI's. The ring of the focus is what tells the current page's.
 */
export const pageStates = (variant: PaginationVariant, color: PaginationColor, selected: boolean) => (theme: Theme): CSSObject => {
  const paint = paginationPaint(theme, variant, color);
  const press = (): CSSObject => (selected && variant !== 'minimal' ? plainButtonPress(theme, 'solid', { backgroundColor: paint.current.fill, color: paint.current.ink }) : pressMarkStyles(theme));
  return { ...ownInk(variant, selected, paint), ...(variant !== 'dots' && press()), '&:where(:focus-visible)': pageRing(theme) };
};

// One variant applies at a time, so a lookup replaces the mutually exclusive
// spreads.
const ITEM_VARIANTS: Record<PaginationVariant, (theme: Theme, paint: Paint, customSize?: string) => CSSObject> = {
  default: (theme, paint) => ({
      borderRadius: theme.spacing(DEFAULT_ITEM_RADIUS),
      '&:hover': {
        backgroundColor: paint.idle.wash,
        transform: `translateY(${rem(theme, -1)})`,
        boxShadow: `0 ${rems(theme, 2, 8)} ${paint.glow(0.15)}` },
      '&.Mui-selected': {
        ...selectedGround(paint),
        boxShadow: selectedShadow(theme, paint, SELECTED_LIFT.default),
        '&:hover': {
          backgroundColor: paint.current.hover,
          transform: `translateY(${rem(theme, -2)})` } } }),
  rounded: (theme, paint, customSize) => ({
      borderRadius: '50%',
      minWidth: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      width: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      '&:hover': {
        backgroundColor: paint.idle.wash,
        transform: 'scale(1.1)',
        boxShadow: `0 ${rems(theme, 4, 16)} ${paint.glow(0.2)}` },
      '&.Mui-selected': {
        ...selectedGround(paint),
        transform: `scale(${SELECTED_LIFT.rounded.scale})`,
        boxShadow: selectedShadow(theme, paint, SELECTED_LIFT.rounded),
        '&:hover': {
          backgroundColor: paint.current.hover,
          transform: 'scale(1.15)' } } }),
  dots: (theme, paint, customSize) => ({
      borderRadius: '50%',
      minWidth: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      width: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      height: rem(theme, scaleFor(customSize ?? '', DOT_SIDE)),
      fontSize: 0,
      backgroundColor: paint.idle.ground,
      '&:hover': {
        backgroundColor: paint.idle.wash,
        transform: 'scale(1.3)' },
      '&.Mui-selected': {
        backgroundColor: paint.current.fill,
        transform: `scale(${DOT_SELECTED_SCALE})`,
        '&:hover': {
          backgroundColor: paint.current.hover,
          transform: 'scale(1.4)' } },
      '&.MuiPaginationItem-previousNext, &.MuiPaginationItem-firstLast': {
        display: 'none' } }),
  minimal: (theme, paint) => ({
      borderRadius: theme.spacing(MINIMAL_ITEM_RADIUS),
      backgroundColor: paint.idle.ground,
      color: paint.idle.ink,
      padding: theme.spacing(MINIMAL_ITEM_PADDING.y, MINIMAL_ITEM_PADDING.x),
      '&:where(.Mui-focusVisible)': { backgroundColor: paint.idle.focus.ground, color: paint.idle.focus.ink },
      '&:hover': {
        backgroundColor: paint.idle.wash,
        color: paint.idle.washInk },
      '&.Mui-selected': {
        backgroundColor: 'transparent',
        color: paint.word,
        fontWeight: MINIMAL_SELECTED.weight,
        position: 'relative',
        '&:where(.Mui-focusVisible)': { backgroundColor: paint.focus.ground, color: paint.focus.ink },
        '&:where(:hover)': { backgroundColor: paint.idle.wash, color: paint.idle.washInk },
        '&::after': {
          content: '""',
          position: 'absolute',
          bottom: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: MINIMAL_SELECTED.line.width,
          height: rem(theme, MINIMAL_SELECTED.line.height),
          backgroundColor: paint.line,
          borderRadius: rem(theme, MINIMAL_SELECTED.line.radius) } } }) };

const itemSizeStyles = (theme: Theme, customSize?: string): CSSObject =>
  customSize ? (ITEM_SIZE_STYLES[customSize]?.(theme) ?? {}) : {};

const itemVariantStyles = (theme: Theme, { customVariant, customSize, customColor }: PaginationLook): CSSObject =>
  customVariant ? ITEM_VARIANTS[customVariant](theme, paginationPaint(theme, customVariant, customColor ?? 'primary'), customSize) : {};

// The pagination list's own styling, lifted out so the styled() callback is a
// single spread.
export const paginationStyles = ({ theme, ...look }: PaginationLook & { theme: Theme }): CSSObject => ({
  '& .MuiPagination-ul': {
    gap: theme.spacing(paginationGap(look.customVariant)) },

  '& .MuiPaginationItem-root': {
    ...itemSizeStyles(theme, look.customSize),
    ...itemVariantStyles(theme, look),
    transition: 'all 0.2s ease',
    fontWeight: PAGINATION_WEIGHT,
    ...haloStyles(theme),
  },

  // Hide ellipsis for dots variant
  ...(look.customVariant === 'dots' && {
    '& .MuiPaginationItem-ellipsis': {
      display: 'none' } }) });
