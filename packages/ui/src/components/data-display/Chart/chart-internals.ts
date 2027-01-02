import type { Theme } from '@mui/material/styles/index.js';
import type { CSSProperties } from 'react';

import { chartCard, type ChartInk, chartInk, type ChartLook, type ChartPaints, glowOf, gradientOf } from './Chart.ink';
import { plotHeightPx, presetOf } from './Chart.metrics';
import type { ChartProps } from './Chart.types';
import { uiInk } from '../../../tokens/ui-ink';
import { accentFor, rem, remPx } from '../../../tokens/scales';

/**
 * Non-JSX internals of the prop-driven Chart: size/variant styling, palette
 * resolution and series auto-detection. Split from Chart.tsx to keep every
 * function inside the repo's complexity budget.
 */

export interface SizeStyles {
  /** The plot's height in rendered px — Recharts sizes from a number — through the type scale. */
  height: number;
  fontSize: string;
  /**
   * Gap between an axis line and its tick labels, in rendered px, through the
   * type scale.
   *
   * Recharts' default of 2 is not enough. The bottom VALUE tick is centred on
   * the x-axis line, so its text box reaches ~0.79em BELOW that line, while
   * the category labels begin 2px under the 6px tick mark — the two collide at
   * the axis corner, at every viewport. Each value below is ~0.8em of its own
   * font size, which clears the value label's descender with ~6px to spare.
   */
  tickMargin: number;
}

export function getSizeStyles(theme: Theme, size: ChartProps['size'], height?: number): SizeStyles {
  const preset = presetOf(size);
  return {
    height: remPx(theme, plotHeightPx(size, height)),
    fontSize: rem(theme, preset.fontPx),
    tickMargin: remPx(theme, preset.tickMarginPx),
  };
}

/** What this theme names for a chart: the neon card it may state itself, the accent of `color` and the roles in turn. */
const paintsOf = (theme: Theme, color: ChartProps['color'] = 'primary'): ChartPaints => {
  const { primary, secondary, success, warning, error, info } = theme.palette;
  return { neon: uiInk(theme).dataVizNeon, accent: accentFor(theme, color), roles: [primary, secondary, success, warning, error, info] };
};

/** The inks of the chart `look` asks for, inside what lies around it. */
export const inkOfChart = (theme: Theme, look: ChartLook & Pick<ChartProps, 'color'>): ChartInk => chartInk(theme, look, paintsOf(theme, look.color));

type SxStyles = Record<string, unknown>;

interface VariantOptions {
  variant: NonNullable<ChartProps['variant']>;
  color: NonNullable<ChartProps['color']>;
  glow: boolean;
  pulse: boolean;
  glass: boolean;
  gradient: boolean;
  disabled: boolean;
}

function effectStyles(theme: Theme, options: VariantOptions): SxStyles {
  const { lit, out } = glowOf(accentFor(theme, options.color));
  const glow = options.glow ? { boxShadow: `0 0 ${rem(theme, 30)} ${lit}` } : {};
  const pulse = options.pulse
    ? {
        animation: 'pulse 2s infinite',
        '@keyframes pulse': {
          '0%': { boxShadow: `0 0 0 0 ${lit}` },
          '70%': { boxShadow: `0 0 0 ${rem(theme, 20)} ${out}` },
          '100%': { boxShadow: `0 0 0 0 ${out}` },
        },
      }
    : {};
  return { ...glow, ...pulse };
}

function variantSurface(theme: Theme, options: VariantOptions): SxStyles {
  const card = chartCard(theme, options, paintsOf(theme, options.color));
  switch (options.variant) {
    case 'glass':
      return {
        backgroundColor: card.glass,
        backdropFilter: `blur(${rem(theme, 20)})`,
        border: `1px solid ${card.glassBorder}`,
      };
    case 'gradient':
      return { background: card.stops ? gradientOf(card.stops) : theme.palette.background.paper };
    case 'elevated':
      return { boxShadow: theme.shadows[4] };
    case 'minimal':
      return { border: 'none', backgroundColor: 'transparent' };
    case 'neon':
      return {
        backgroundColor: card.neon,
        border: `1px solid ${card.neonBorder}`,
        '& .recharts-cartesian-grid-horizontal line, & .recharts-cartesian-grid-vertical line': {
          stroke: card.neonGrid,
        },
      };
    default:
      return { backgroundColor: theme.palette.background.paper };
  }
}

export function getVariantStyles(theme: Theme, options: VariantOptions): SxStyles {
  return {
    borderRadius: theme.spacing(1),
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    opacity: options.disabled ? 0.5 : 1,
    pointerEvents: options.disabled ? ('none' as const) : ('auto' as const),
    ...effectStyles(theme, options),
    ...variantSurface(theme, options),
  };
}

/** An axis' labels. */
export const axisTextStyle = (ink: ChartInk, fontSize: string): CSSProperties => ({
  fontSize,
  fill: ink.tick,
  // Ticks are columns of digits: they have to line up between rows.
  fontVariantNumeric: 'tabular-nums',
});
