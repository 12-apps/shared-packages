import { keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { BreadcrumbsBaseProps } from './Breadcrumbs.base';
import {
  BAR_GLASS,
  BAR_PADDING_X,
  BAR_RADIUS,
  barPaddingY,
  CRUMB_BOX,
  CRUMB_FOCUS,
  crumbFontSize,
  LIST_GAP_NARROW,
  separatorGap,
} from './Breadcrumbs.metrics';
import { glassBar, linkCrumb, separatorInk } from './Breadcrumbs.paint';
import { ownPaper } from '../../../tokens/own-paper';
import { rem } from '../../../tokens/relative';
import { roleGradient } from '../../../tokens/role-paint';

/** What the caller picked for the whole trail. */
interface TrailStyle {
  size?: BreadcrumbsBaseProps['size'];
  color?: BreadcrumbsBaseProps['color'];
  visualStyle?: BreadcrumbsBaseProps['variant'];
}

export const slideIn = (theme: Theme) => keyframes`
  from {
    opacity: 0;
    transform: translateX(${rem(theme, -10)});
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

const glassShadow = (theme: Theme, elevation: number): string => {
  const { shadow, light } = glassBar(theme);
  return `0 ${rem(theme, elevation * BAR_GLASS.offsetPerStep)} ${rem(theme, elevation * BAR_GLASS.blurPerStep)} ${shadow}, inset 0 ${rem(theme, 1)} 0 ${light}`;
};

const BAR_VARIANTS: Record<string, (theme: Theme, elevation: number) => CSSObject> = {
  glass: (theme, elevation) => ({
      background: glassBar(theme).ground,
      backdropFilter: `blur(${rem(theme, 10)})`,
      WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
      border: `1px solid ${glassBar(theme).line}`,
      boxShadow: glassShadow(theme, elevation) }),
  elevated: (theme, elevation) => ({
      ...ownPaper(theme),
      boxShadow: theme.shadows[elevation] || theme.shadows[1],
      borderRadius: theme.spacing(BAR_RADIUS.elevated) }),
  outlined: (theme, _elevation) => ({
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: theme.spacing(BAR_RADIUS.outlined) }) };

// Spacing for the separator glyphs between crumbs, and the ink they inherit wherever they stand.
const separatorStyles = (theme: Theme, { size, color, visualStyle }: TrailStyle): CSSObject => ({
  color: separatorInk(theme, visualStyle, color),
  '& .MuiBreadcrumbs-separator': {
      marginLeft: theme.spacing(separatorGap(size)),
      marginRight: theme.spacing(separatorGap(size)),
      transition: 'all 0.2s ease' } });

// Only one visual style applies at a time, so a lookup replaces three mutually
// exclusive spreads.
const barVariantStyles = (theme: Theme, visualStyle: string | undefined, elevation: number): CSSObject =>
  visualStyle ? (BAR_VARIANTS[visualStyle]?.(theme, elevation) ?? {}) : {};

// The bar's own styling, lifted out so the styled() callback is a single spread
// rather than seventy lines of conditionals.
export const breadcrumbsBarStyles = ({ theme, elevation = 0, ...trail }: TrailStyle & { theme: Theme; elevation?: number }): CSSObject => ({
    padding: theme.spacing(barPaddingY(trail.size), BAR_PADDING_X),
    borderRadius: theme.spacing(trail.visualStyle === 'glass' ? BAR_RADIUS.glass : BAR_RADIUS.default),
  ...barVariantStyles(theme, trail.visualStyle, elevation),
    animation: `${slideIn(theme)} 0.3s ease-out`,
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    position: 'relative',

    '& .MuiBreadcrumbs-ol': {
      alignItems: 'center',
      flexWrap: 'nowrap',
      [theme.breakpoints.down('sm')]: {
        flexWrap: 'wrap',
        gap: theme.spacing(LIST_GAP_NARROW) } },

    ...separatorStyles(theme, trail),

    '&:hover': {
      ...(trail.visualStyle === 'glass' && {
        background: glassBar(theme).hover,
        boxShadow: `0 ${rem(theme, elevation * 6)} ${rem(theme, elevation * 12)} ${glassBar(theme).lifted}` }) } });

/** The sheen that slides in over the wash of a crumb on glass under a pointer: under the word, in a layer of the crumb's own. */
const linkSheenStyles = (theme: Theme, [from, to]: readonly [string, string]): CSSObject => ({
        isolation: 'isolate',
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: -1,
          background: roleGradient(135, from, to),
          opacity: 0,
          transition: 'opacity 0.3s ease',
          borderRadius: 'inherit' } });

const stateInk = (state: string): string => `&:where(${state}), &:where(${state}):hover, &:where(${state})[data-hover="true"]`;

export const breadcrumbLinkStyles = ({ theme, size, visualStyle }: TrailStyle & { theme: Theme }): CSSObject => {
  const { ink, hover, pressed, focus, ring, sheen } = linkCrumb(theme, visualStyle);
  return {
    ...(visualStyle === 'glass' ? linkSheenStyles(theme, sheen) : {}),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(CRUMB_BOX.gap),
    textDecoration: 'none',
    fontSize: rem(theme, crumbFontSize(size, false)),
    fontWeight: 400,
    color: ink,
    padding: theme.spacing(CRUMB_BOX.wide.y, CRUMB_BOX.wide.x),
    borderRadius: theme.spacing(CRUMB_BOX.radius),
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',

    '&:hover, &[data-hover="true"]': {
      color: hover.ink,
      backgroundColor: hover.ground,
      transform: `translateY(${rem(theme, -1)})`,

      '&::before': {
        opacity: 1 },

      '& .breadcrumb-icon': {
        transform: 'scale(1.1)' } },

    '&:active': {
      transform: 'translateY(0)',
      backgroundColor: pressed.ground },

    '&:focus-visible': {
      outline: `${rem(theme, CRUMB_FOCUS.width)} solid ${ring}`,
      outlineOffset: rem(theme, CRUMB_FOCUS.offset),
      backgroundColor: focus.ground },

    // The ink of these two weighs what the crumb's own does, so a colour a screen writes for its links stays on: no more than the hover's under a pointer.
    [stateInk(':active')]: { color: pressed.ink },
    [stateInk(':focus-visible')]: { color: focus.ink },

    '& .breadcrumb-icon': {
      transition: 'transform 0.2s ease' },

    // Mobile responsiveness
    [theme.breakpoints.down('sm')]: {
      fontSize: rem(theme, crumbFontSize(size, true)),
      padding: theme.spacing(CRUMB_BOX.narrow.y, CRUMB_BOX.narrow.x) } };
};

export const sizeIconMap = {
  xs: 'small',
  sm: 'small',
  md: 'small',
  lg: 'medium',
  xl: 'medium',
} as const;
