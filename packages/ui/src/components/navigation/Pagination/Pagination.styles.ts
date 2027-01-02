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
import { plainButtonStates } from '../../form/Button/Button.styles';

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

/** The selected page: its fill, the ink on it and the line round it, which MUI draws quiet while it is off. */
const selectedGround = ({ current, edge }: Paint): CSSObject => ({
  backgroundColor: current.fill,
  color: current.ink,
  '&:not(.Mui-disabled)': { borderColor: edge } });

/** A page under the keyboard's focus; one that is off takes none. It outweighs MUI's own rule, which comes before or after ours by what was drawn first. */
const focusedPage = ({ idle, focus }: Paint): CSSObject => ({
  '&.MuiPaginationItem-root.Mui-focusVisible:not(.Mui-disabled)': { backgroundColor: idle.focus.ground, color: idle.focus.ink },
  '&.MuiPaginationItem-root.Mui-selected.Mui-focusVisible:not(.Mui-disabled)': { backgroundColor: focus.ground, color: focus.ink } });

/** A dot under the keyboard's focus keeps its own look, over MUI's grounds: the ring beside it shows the focus. */
const focusedDot = ({ idle, current }: Paint): CSSObject => ({
  '&.MuiPaginationItem-root.Mui-focusVisible:not(.Mui-disabled)': { backgroundColor: idle.ground },
  '&.MuiPaginationItem-root.Mui-selected.Mui-focusVisible:not(.Mui-disabled)': { backgroundColor: current.fill } });

/**
 * One item under a press and under the keyboard, as the library's `Button` (FUT-8234): MUI's ripple is the number's own ink
 * over the number. On a fill it is laid under the number, away from its ink; anywhere else it is a ring inside the edge, and
 * the page keeps its rest look. A dot has no number, and keeps MUI's. The ring of the focus is what tells the current page's.
 */
export const pageStates = (variant: PaginationVariant, color: PaginationColor, selected: boolean) => (theme: Theme): CSSObject => {
  const { current, idle, word } = paginationPaint(theme, variant, color);
  const filled = selected && variant !== 'minimal';
  const look = filled ? { backgroundColor: current.fill, color: current.ink } : { backgroundColor: idle.ground, color: selected ? word : idle.ink };
  // The doubled class outweighs the list's rules, whichever sheet comes first.
  return { '&.MuiPaginationItem-root.MuiPaginationItem-root': variant === 'dots' ? focusRingStyles(theme, 'solid') : plainButtonStates(theme, filled ? 'solid' : 'outline', look) };
};

// One variant applies at a time, so a lookup replaces the mutually exclusive
// spreads.
const ITEM_VARIANTS: Record<PaginationVariant, (theme: Theme, paint: Paint, customSize?: string) => CSSObject> = {
  default: (theme, paint) => ({
      borderRadius: theme.spacing(DEFAULT_ITEM_RADIUS),
      color: paint.idle.ink,
      '&:hover': {
        backgroundColor: paint.idle.wash,
        color: paint.idle.washInk,
        transform: `translateY(${rem(theme, -1)})`,
        boxShadow: `0 ${rems(theme, 2, 8)} ${paint.glow(0.15)}` },
      '&.Mui-selected': {
        ...selectedGround(paint),
        boxShadow: selectedShadow(theme, paint, SELECTED_LIFT.default),
        '&:hover': {
          backgroundColor: paint.current.hover,
          transform: `translateY(${rem(theme, -2)})` } },
      ...focusedPage(paint) }),
  rounded: (theme, paint, customSize) => ({
      borderRadius: '50%',
      color: paint.idle.ink,
      minWidth: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      width: rem(theme, scaleFor(customSize ?? '', ROUNDED_SIDE)),
      '&:hover': {
        backgroundColor: paint.idle.wash,
        color: paint.idle.washInk,
        transform: 'scale(1.1)',
        boxShadow: `0 ${rems(theme, 4, 16)} ${paint.glow(0.2)}` },
      '&.Mui-selected': {
        ...selectedGround(paint),
        transform: `scale(${SELECTED_LIFT.rounded.scale})`,
        boxShadow: selectedShadow(theme, paint, SELECTED_LIFT.rounded),
        '&:hover': {
          backgroundColor: paint.current.hover,
          transform: 'scale(1.15)' } },
      ...focusedPage(paint) }),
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
      ...focusedDot(paint),
      '&.MuiPaginationItem-previousNext, &.MuiPaginationItem-firstLast': {
        display: 'none' } }),
  minimal: (theme, paint) => ({
      borderRadius: theme.spacing(MINIMAL_ITEM_RADIUS),
      backgroundColor: paint.idle.ground,
      color: paint.idle.ink,
      padding: theme.spacing(MINIMAL_ITEM_PADDING.y, MINIMAL_ITEM_PADDING.x),
      '&:hover': {
        backgroundColor: paint.idle.wash,
        color: paint.idle.washInk },
      '&.Mui-selected': {
        backgroundColor: 'transparent',
        color: paint.word,
        fontWeight: MINIMAL_SELECTED.weight,
        position: 'relative',
        '&:hover': { backgroundColor: paint.idle.wash, color: paint.idle.washInk },
        '&::after': {
          content: '""',
          position: 'absolute',
          bottom: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: MINIMAL_SELECTED.line.width,
          height: rem(theme, MINIMAL_SELECTED.line.height),
          backgroundColor: paint.line,
          borderRadius: rem(theme, MINIMAL_SELECTED.line.radius) } },
      ...focusedPage(paint) }) };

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
  },

  // Hide ellipsis for dots variant
  ...(look.customVariant === 'dots' && {
    '& .MuiPaginationItem-ellipsis': {
      display: 'none' } }) });
