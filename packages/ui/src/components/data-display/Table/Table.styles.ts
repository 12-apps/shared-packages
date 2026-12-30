import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { TableDensity, TableStripeColor } from './Table.types';
import { TABLE_DENSITY_METRICS } from './Table.metrics';
import { ROW_TINT, SURFACE_TINT } from './TableCellLook';
import type { PartPaint } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';

const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 1;
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, 10)} currentColor;
    opacity: 0;
  }
  100% {
    box-shadow: 0 0 0 0 currentColor;
    opacity: 0;
  }
`;

// Density configurations. The row height stays design px (`…Px`) and goes
// through `rem` where the cell is drawn.
const getDensityConfig = (theme: Theme, density: TableDensity = 'normal') => {
  const metrics = TABLE_DENSITY_METRICS[density];
  return {
    rowHeightPx: metrics.rowHeight,
    cellPadding: rems(theme, ...metrics.cellPadding),
    fontSize: rem(theme, metrics.fontSize),
    headerPadding: rems(theme, ...metrics.headerPadding) };
};

const getStripeColorFromTheme = (theme: { palette: { primary: { main: string }; secondary: { main: string }; info: { main: string }; success: { main: string }; warning: { main: string }; error: { main: string }; action: { hover: string } } }, stripeColor: TableStripeColor = 'neutral') => {
  const colorMap: Record<TableStripeColor, string> = {
    primary: theme.palette.primary.main,
    secondary: theme.palette.secondary.main,
    info: theme.palette.info.main,
    success: theme.palette.success.main,
    warning: theme.palette.warning.main,
    danger: theme.palette.error.main,
    neutral: theme.palette.action.hover };
  return colorMap[stripeColor];
};

/**
 * The zebra stripe for one body row.
 *
 * `neutral` — the default — resolves to `palette.action.hover`, which ALREADY
 * carries its subtlety in its own alpha (`rgba(0,0,0,0.04)` in the light
 * theme). MUI's `alpha()` REPLACES that channel rather than multiplying it, so
 * re-alpha-ing it at 0.5 amplified the tint 12.5× into `rgba(0,0,0,0.5)` —
 * solid #808080 on a white card, which reads as a selected or errored row
 * rather than as a stripe (FUT-755). It is used as-is instead.
 *
 * The named colours are opaque `*.main` values with no alpha of their own, so
 * they still need one.
 */
const stripeRowColor = (
  theme: Parameters<typeof getStripeColorFromTheme>[0],
  stripeColor: TableStripeColor = 'neutral',
): string => {
  const color = getStripeColorFromTheme(theme, stripeColor);
  return stripeColor === 'neutral' ? color : alpha(color, 0.15);
};

/** A ground, and the same told to a fixed column's cells, whose own opaque one hides it. */
const ground = (color: string, fixed?: boolean): CSSObject => ({
  backgroundColor: color,
  ...(fixed ? { [ROW_TINT]: color } : {}) });

/** `glass` and `gradient`: how much of the paper, or of the two brand colours, lies over what is around. */
const GLASS_SHARE = 0.1;
const gradientEnds = ({ palette }: Pick<Theme, 'palette'>): [string, string] => [alpha(palette.primary.main, 0.05), alpha(palette.secondary.main, 0.05)];

/** What a table paints under its cells, as `OnPage` takes it: `default` and `striped` are the page's paper, `minimal` and `plain` lay nothing. */
export const tablePaint = (theme: Pick<Theme, 'palette'>, variant: string | undefined): PartPaint => {
  if (variant === 'default' || variant === 'striped') return {};
  if (variant === 'glass') return { veil: true, paper: [GLASS_SHARE] };
  return { layers: variant === 'gradient' ? [gradientEnds(theme)] : [] };
};

// One variant applies at a time, so a lookup replaces the mutually exclusive
// spreads.
const TABLE_VARIANTS: Record<string, (args: VariantArgs) => CSSObject> = {
  default: ({ theme, fixed }) => ({
      backgroundColor: theme.palette.background.paper,
      '& .MuiTableHead-root': ground(alpha(theme.palette.primary.main, 0.1), fixed) }),
  striped: ({ theme, stripeColor, fixed }) => ({
      backgroundColor: theme.palette.background.paper,
      '& .MuiTableBody-root .MuiTableRow-root:nth-of-type(even)': ground(stripeRowColor(theme, stripeColor), fixed) }),
  glass: ({ theme }) => ({
      backgroundColor: alpha(theme.palette.background.paper, GLASS_SHARE),
      backdropFilter: `blur(${rem(theme, 20)})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}` }),
  minimal: ({ theme }) => ({
      backgroundColor: 'transparent',
      '& .MuiTableCell-root': {
        borderBottom: `1px solid ${alpha(theme.palette.divider, 0.1)}` } }),
  // A fixed column lays each gradient's first stop flat.
  gradient: ({ theme, fixed }) => ({
      ...(fixed ? { [SURFACE_TINT]: alpha(theme.palette.primary.main, 0.05) } : {}),
      background: `linear-gradient(135deg, ${gradientEnds(theme).join(', ')})`,
      border: `1px solid ${alpha(theme.palette.divider, 0.2)}`,
      '& .MuiTableHead-root': {
        background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.15)}, ${alpha(theme.palette.secondary.main, 0.15)})`,
        ...(fixed ? { [ROW_TINT]: alpha(theme.palette.primary.main, 0.15) } : {}) },
      '& .MuiTableCell-root': {
        borderBottom: `1px solid ${alpha(theme.palette.divider, 0.15)}` } }),
  // Keyed off the cell's own slots: `& .MuiTableCell-root` here would replace the density's rule.
  plain: ({ theme }) => ({
      borderRadius: 0,
      overflow: 'visible',
      '& .MuiTableCell-body': {
        borderBottom: `1px solid ${theme.palette.divider}` },
      '& .MuiTableCell-head': {
        borderBottom: `${rem(theme, 2)} solid ${theme.palette.divider}` } }) };

type VariantArgs = {
  theme: Theme;
  densityConfig: ReturnType<typeof getDensityConfig>;
  stripeColor?: TableStripeColor;
  fixed?: boolean;
};

const tableVariantStyles = (args: VariantArgs, customVariant?: string): CSSObject =>
  customVariant ? (TABLE_VARIANTS[customVariant]?.(args) ?? {}) : {};

/**
 * A virtualised table (FUT-2668). Fixed layout takes the column widths from the
 * header — a column's declared `width`, the rest sharing what is left — so they
 * hold still while different rows mount (it ignores a column's `minWidth`). A
 * body cell drops its vertical padding and the density's height: the pitch is
 * `rowHeight`, and the cell's content wrapper is exactly that tall.
 *
 * The checkbox column is MUI's 48 wide, and fixed layout holds it there. The
 * density's side padding would leave its checkbox 16 of that and clip it in the
 * body, so it keeps MUI's own checkbox padding (4 on the left, none on the
 * right), in the header and the body alike. After the sticky header's rule,
 * which it would otherwise lose to.
 */
const virtualisedStyles = (theme: Theme): CSSObject => ({
  tableLayout: 'fixed',
  '& .MuiTableBody-root .MuiTableCell-root': {
    paddingTop: 0,
    paddingBottom: 0,
    height: 'auto' },
  '& .MuiTableHead-root .MuiTableCell-paddingCheckbox, & .MuiTableBody-root .MuiTableCell-paddingCheckbox': {
    paddingLeft: rem(theme, 4),
    paddingRight: 0 } });

// Sticky headers and row hover are independent of the variant.
const stickyHeaderStyles = (
  theme: Theme,
  densityConfig: ReturnType<typeof getDensityConfig>,
  fixed?: boolean,
): CSSObject => ({
      '& .MuiTableHead-root': {
        position: 'sticky',
        top: 0,
        zIndex: 100,
        backgroundColor: theme.palette.background.paper,
        // Its paper covers the table's own ground, so a fixed column's header lays neither wash.
        ...(fixed ? { [ROW_TINT]: 'transparent', [SURFACE_TINT]: 'transparent' } : {}),
        '& .MuiTableCell-root': {
          borderBottom: `${rem(theme, 2)} solid ${theme.palette.divider}`,
          fontWeight: 600,
          padding: densityConfig.headerPadding } } });

const hoverableRowStyles = (theme: Theme, fixed?: boolean): CSSObject => ({
      '& .MuiTableBody-root .MuiTableRow-root:hover': {
        ...ground(alpha(theme.palette.primary.main, 0.08), fixed),
        cursor: 'pointer',
        transition: 'background-color 0.15s ease-in-out' } });

/**
 * A fixed column's table. A collapsed border belongs to the table, not to its
 * cell, and would scroll away from under a cell that sticks.
 */
const fixedColumnStyles: CSSObject = {
  borderCollapse: 'separate',
  borderSpacing: 0,
  [ROW_TINT]: 'transparent',
  [SURFACE_TINT]: 'transparent' };

// glow and pulse combine into three distinct looks, spelled out rather than
// layered — the glow-only shadow differs from the one used when both are on.
const emphasisStyles = (theme: Theme, glow?: boolean, pulse?: boolean): CSSObject => {
  if (glow && pulse) return ({
      position: 'relative',
      boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(theme.palette.primary.main, 0.3)} !important`,
      filter: 'brightness(1.05)',
      '&::after': {
        content: '""',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 'inherit',
        backgroundColor: theme.palette.primary.main,
        opacity: 0.1,
        animation: `${pulseAnimation(theme)} 2s infinite`,
        pointerEvents: 'none',
        zIndex: -1 } });
  if (glow) return ({
      boxShadow: `${rems(theme, 0, 0, 20, 5)} ${alpha(theme.palette.primary.main, 0.3)} !important`,
      filter: 'brightness(1.05)' });
  if (pulse) return ({
      position: 'relative',
      '&::after': {
        content: '""',
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 'inherit',
        backgroundColor: theme.palette.primary.main,
        opacity: 0.1,
        animation: `${pulseAnimation(theme)} 2s infinite`,
        pointerEvents: 'none',
        zIndex: -1 } });

  return {};
};

// The table's own styling, lifted out so the styled() callback just forwards
// its props.
export const tableStyles = ({
  theme,
  customVariant,
  glow,
  pulse,
  hoverable,
  density,
  stickyHeader,
  stripeColor = 'neutral',
  virtualised,
  sectioned,
  fixed }: {
  theme: Theme;
  customVariant?: string;
  glow?: boolean;
  pulse?: boolean;
  hoverable?: boolean;
  density?: TableDensity;
  stickyHeader?: boolean;
  stripeColor?: TableStripeColor;
  /** The body is a virtual window, drawn at `rowHeight`. */
  virtualised?: boolean;
  /** The rows are in `sections`, whose headings stick to the scroller's left. */
  sectioned?: boolean;
  /** The first column sticks to the scroller's left. */
  fixed?: boolean;
}): CSSObject => {
  const densityConfig = getDensityConfig(theme, density);

  return {
    // `overflow: hidden` makes the `<table>` a scroll container, which stops
    // a `stickyHeader`'s `<thead>` sticking within it — a sticky element
    // sticks within its nearest ancestor scroll container (FUT-2677). With
    // `stickyHeader`, the rounded clip moves to the `TableContainer` instead
    // (`containerStyle` and `scrollerRadiusStyle` in `Table.helpers.ts`), which already clips a
    // scrolling table.
    // `clip` cuts the corners the same and is no scroll container, so a
    // section's heading or a fixed column sticks within the `TableContainer`.
    ...(stickyHeader ? {} : { borderRadius: theme.spacing(1), overflow: sectioned || fixed ? 'clip' : 'hidden' }),
    transition: 'all 0.3s ease',
    position: 'relative',
    ...(fixed ? fixedColumnStyles : {}),

    // Density styles
    '& .MuiTableCell-root': {
      padding: densityConfig.cellPadding,
      fontSize: densityConfig.fontSize,
      height: rem(theme, densityConfig.rowHeightPx) },

    // Sticky header
    ...tableVariantStyles({ theme, densityConfig, stripeColor, fixed }, customVariant),
    ...(stickyHeader ? stickyHeaderStyles(theme, densityConfig, fixed) : {}),
    ...(hoverable ? hoverableRowStyles(theme, fixed) : {}),
    ...emphasisStyles(theme, glow, pulse),
    ...(virtualised ? virtualisedStyles(theme) : {}),


    // Variant styles

    // Hoverable rows


    // Selection styles
    '& .MuiTableRow-root.selected': {
      ...ground(alpha(theme.palette.primary.main, 0.12), fixed),
      '&:hover': ground(alpha(theme.palette.primary.main, 0.16), fixed) },

    // Glow effect


    // Pulse animation


    // Both glow and pulse

  };
}
