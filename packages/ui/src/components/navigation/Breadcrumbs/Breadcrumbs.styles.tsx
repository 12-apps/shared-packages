import { alpha, keyframes } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { themeContrast } from '../../../tokens/contrast';
import { tintOf } from '../../../tokens/declared-role';
import { framedEdge } from '../../../tokens/framed-edge';
import { absoluteInk, modeInk, shadowInk, sheen, uiInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';
import {
  ACTIVE_CRUMB,
  BAR_GLASS,
  BAR_PADDING_X,
  BAR_RADIUS,
  barPaddingY,
  CRUMB_BOX,
  CRUMB_FOCUS,
  CRUMB_GLASS,
  CRUMB_PRESSED_ALPHA,
  crumbFontSize,
  LIST_GAP_NARROW,
  SEPARATOR_ALPHA,
  separatorGap,
} from './Breadcrumbs.metrics';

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

export const pulse = (theme: Theme) => {
  const indigo = uiInk(theme).effectGlow.brandIndigo;
  return keyframes`
  0% {
    box-shadow: 0 0 0 0 ${alpha(indigo, 0.4)};
  }
  70% {
    box-shadow: 0 0 0 ${rem(theme, 10)} ${alpha(indigo, 0)};
  }
  100% {
    box-shadow: 0 0 0 0 ${alpha(indigo, 0)};
  }
`;
};

/** The frosted ground of the glass bar, and of the list the "..." opens. */
export const glassGround = (theme: Theme, opacity: number): string =>
  theme.palette.mode === 'dark' ? alpha(uiInk(theme).glassSlate, opacity) : sheen(theme, opacity);

/** What the bar paints under its crumbs, at rest and pointed at; null for a variant that paints no glass. */
export const barGround = (theme: Theme, visualStyle: string | undefined): { fills: string[] } | null =>
  visualStyle === 'glass' ? { fills: [glassGround(theme, BAR_GLASS.alpha), glassGround(theme, BAR_GLASS.hoverAlpha)] } : null;

/** The border of the glass bar on what is behind it: `around` is the theme there, not the one the crumbs are drawn in. */
export const barEdge = (around: Theme, visualStyle: string | undefined): string | undefined => {
  const ground = barGround(around, visualStyle);
  return ground ? framedEdge(around, { edge: alpha(modeInk(around), BAR_GLASS.borderAlpha), fills: ground.fills }, themeContrast(around).nonText, absoluteInk(around)) : undefined;
};

const BAR_VARIANTS: Record<string, (theme: Theme, elevation: number) => CSSObject> = {
  glass: (theme, elevation) => ({
      background: glassGround(theme, BAR_GLASS.alpha),
      backdropFilter: `blur(${rem(theme, 10)})`,
      WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
      boxShadow:
        theme.palette.mode === 'dark'
          ? `0 ${rem(theme, elevation * BAR_GLASS.offsetPerStep)} ${rem(theme, elevation * BAR_GLASS.blurPerStep)} ${shadowInk(theme, BAR_GLASS.shadow.dark)}, inset 0 ${rem(theme, 1)} 0 ${sheen(theme, BAR_GLASS.highlight.dark)}`
          : `0 ${rem(theme, elevation * BAR_GLASS.offsetPerStep)} ${rem(theme, elevation * BAR_GLASS.blurPerStep)} ${shadowInk(theme, BAR_GLASS.shadow.light)}, inset 0 ${rem(theme, 1)} 0 ${sheen(theme, BAR_GLASS.highlight.light)}` }),
  elevated: (theme, elevation) => ({
      background: theme.palette.background.paper,
      boxShadow: theme.shadows[elevation] || theme.shadows[1],
      borderRadius: theme.spacing(BAR_RADIUS.elevated) }),
  outlined: (theme, _elevation) => ({
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: theme.spacing(BAR_RADIUS.outlined) }) };

// Spacing and colour for the separator glyphs between crumbs.
const separatorStyles = (
  theme: Theme,
  size: string | undefined,
  color: string | undefined,
  _visualStyle: string | undefined,
): CSSObject => ({
  '& .MuiBreadcrumbs-separator': {
      marginLeft: theme.spacing(separatorGap(size)),
      marginRight: theme.spacing(separatorGap(size)),
      opacity: SEPARATOR_ALPHA,
      transition: 'all 0.2s ease',
      ...(color === 'primary' && {
        color: theme.palette.primary.main }),
      ...(color === 'secondary' && {
        color: theme.palette.secondary.main }) } });

// Only one visual style applies at a time, so a lookup replaces three mutually
// exclusive spreads.
const barVariantStyles = (theme: Theme, visualStyle: string | undefined, elevation: number): CSSObject =>
  visualStyle ? (BAR_VARIANTS[visualStyle]?.(theme, elevation) ?? {}) : {};

// The bar's own styling, lifted out so the styled() callback is a single spread
// rather than seventy lines of conditionals.
export const breadcrumbsBarStyles = ({
  theme,
  size,
  color,
  visualStyle,
  elevation = 0,
  edge }: {
  theme: Theme;
  size?: string;
  color?: string;
  visualStyle?: string;
  elevation?: number;
  edge?: string;
}): CSSObject => ({
    padding: theme.spacing(barPaddingY(size), BAR_PADDING_X),
    borderRadius: theme.spacing(visualStyle === 'glass' ? BAR_RADIUS.glass : BAR_RADIUS.default),
  ...barVariantStyles(theme, visualStyle, elevation),
  ...(edge ? { border: `1px solid ${edge}` } : {}),
    animation: `${slideIn(theme)} 0.3s ease-out`,
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
    position: 'relative',

    // Glass morphism effect


    // Elevated variant


    // Outlined variant


    '& .MuiBreadcrumbs-ol': {
      alignItems: 'center',
      flexWrap: 'nowrap',
      [theme.breakpoints.down('sm')]: {
        flexWrap: 'wrap',
        gap: theme.spacing(LIST_GAP_NARROW) } },

    ...separatorStyles(theme, size, color, visualStyle),


    '&:hover': {
      ...(visualStyle === 'glass' && {
        background: glassGround(theme, BAR_GLASS.hoverAlpha),
        boxShadow:
          theme.palette.mode === 'dark'
            ? `0 ${rem(theme, elevation * 6)} ${rem(theme, elevation * 12)} ${shadowInk(theme, 0.4)}`
            : `0 ${rem(theme, elevation * 6)} ${rem(theme, elevation * 12)} ${shadowInk(theme, 0.12)}` }) } });

// The idle glass treatment and the active-crumb treatment are mutually
// exclusive; keeping them as named pieces takes both branches out of the main
// style function.
const linkGlassIdleStyles = (theme: Theme): CSSObject => ({
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: `linear-gradient(135deg, ${alpha(tintOf(theme.palette.primary), 0)} 0%, ${alpha(tintOf(theme.palette.primary), 0.05)} 100%)`,
          opacity: 0,
          transition: 'opacity 0.3s ease',
          borderRadius: 'inherit' } });

const linkActiveStyles = (theme: Theme, visualStyle?: string): CSSObject => ({
      pointerEvents: 'none',
      cursor: 'default',
      color: theme.palette.primary.main,
      fontWeight: ACTIVE_CRUMB.weight,

      ...(visualStyle === 'glass' && {
        background: `linear-gradient(135deg, ${alpha(tintOf(theme.palette.primary), CRUMB_GLASS.from)} 0%, ${alpha(tintOf(theme.palette.primary), CRUMB_GLASS.to)} 100%)`,
        animation: `${pulse(theme)} 2s infinite` }) });

// Hover treatment. The tint is a touch stronger on the glass variant so it still
// reads against the translucent bar.
const linkHoverStyles = (theme: Theme, visualStyle?: string): CSSObject => ({
  '&:hover, &[data-hover="true"]': {
      color: theme.palette.primary.main,
      backgroundColor: alpha(tintOf(theme.palette.primary), visualStyle === 'glass' ? 0.1 : 0.08),
      transform: `translateY(${rem(theme, -1)})`,

      '&::before': {
        opacity: 1 },

      '& .breadcrumb-icon': {
        transform: 'scale(1.1)' } } });

export const breadcrumbLinkStyles = ({
  theme,
  size,
  active,
  visualStyle }: {
  theme: Theme;
  size?: string;
  active?: boolean;
  visualStyle?: string;
}): CSSObject => ({
  ...(visualStyle === 'glass' && !active ? linkGlassIdleStyles(theme) : {}),
  ...(active ? linkActiveStyles(theme, visualStyle) : {}),
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(CRUMB_BOX.gap),
    textDecoration: 'none',
    fontSize: rem(theme, crumbFontSize(size, false)),
    fontWeight: active ? ACTIVE_CRUMB.weight : 400,
    color: active ? theme.palette.text.primary : theme.palette.text.secondary,
    padding: theme.spacing(CRUMB_BOX.wide.y, CRUMB_BOX.wide.x),
    borderRadius: theme.spacing(CRUMB_BOX.radius),
    position: 'relative',
    overflow: 'hidden',
    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',

    // Add subtle background for glass variant


  ...linkHoverStyles(theme, visualStyle),


    '&:active': {
      transform: 'translateY(0)',
      backgroundColor: alpha(tintOf(theme.palette.primary), CRUMB_PRESSED_ALPHA) },

    '&:focus-visible': {
      outline: `${rem(theme, CRUMB_FOCUS.width)} solid ${theme.palette.primary.main}`,
      outlineOffset: rem(theme, CRUMB_FOCUS.offset),
      backgroundColor: alpha(tintOf(theme.palette.primary), CRUMB_FOCUS.washAlpha) },



    '& .breadcrumb-icon': {
      transition: 'transform 0.2s ease' },

    // Mobile responsiveness
    [theme.breakpoints.down('sm')]: {
      fontSize: rem(theme, crumbFontSize(size, true)),
      padding: theme.spacing(CRUMB_BOX.narrow.y, CRUMB_BOX.narrow.x) } });

export const sizeIconMap = {
  xs: 'small',
  sm: 'small',
  md: 'small',
  lg: 'medium',
  xl: 'medium',
} as const;
