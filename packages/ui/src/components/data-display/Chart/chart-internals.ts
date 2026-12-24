import { alpha, type Theme } from '@mui/material/styles/index.js';
import type { CSSProperties } from 'react';

import { plotHeightPx, presetOf } from './Chart.metrics';
import type { ChartProps } from './Chart.types';
import { tintStep } from '../../../tokens/declared-role';
import { uiInk } from '../../../tokens/ink';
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

export function getDefaultColors(theme: Theme, variant: ChartProps['variant'], colors?: string[]): string[] {
  if (colors) return colors;
  if (variant === 'neon') return [...uiInk(theme).dataVizNeon.series];
  return [
    theme.palette.primary.main,
    theme.palette.secondary.main,
    theme.palette.success.main,
    theme.palette.warning.main,
    theme.palette.error.main,
    theme.palette.info.main,
  ];
}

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
  const accent = accentFor(theme, options.color).main;
  const glow = options.glow ? { boxShadow: `0 0 ${rem(theme, 30)} ${alpha(accent, 0.4)}` } : {};
  const pulse = options.pulse
    ? {
        animation: 'pulse 2s infinite',
        '@keyframes pulse': {
          '0%': { boxShadow: `0 0 0 0 ${alpha(accent, 0.4)}` },
          '70%': { boxShadow: `0 0 0 ${rem(theme, 20)} ${alpha(accent, 0)}` },
          '100%': { boxShadow: `0 0 0 0 ${alpha(accent, 0)}` },
        },
      }
    : {};
  return { ...glow, ...pulse };
}

function variantSurface(theme: Theme, options: VariantOptions): SxStyles {
  switch (options.variant) {
    case 'glass':
      return {
        backgroundColor: alpha(theme.palette.background.paper, options.glass ? 0.1 : 0.9),
        backdropFilter: `blur(${rem(theme, 20)})`,
        border: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
      };
    case 'gradient':
      return {
        background: options.gradient
          ? `linear-gradient(135deg, ${alpha(tintStep(accentFor(theme, options.color), 'light'), 0.05)}, ${alpha(tintStep(accentFor(theme, options.color), 'dark'), 0.05)})`
          : theme.palette.background.paper,
      };
    case 'elevated':
      return { boxShadow: theme.shadows[4] };
    case 'minimal':
      return { border: 'none', backgroundColor: 'transparent' };
    case 'neon': {
      const neon = uiInk(theme).dataVizNeon;
      return {
        backgroundColor: neon.ground,
        border: `1px solid ${alpha(neon.accent, 0.3)}`,
        '& .recharts-cartesian-grid-horizontal line, & .recharts-cartesian-grid-vertical line': {
          stroke: alpha(neon.accent, 0.1),
        },
      };
    }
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

interface AxisTextStyles {
  axisStyle: CSSProperties;
  gridStroke: string;
  /**
   * Multiplier applied to `gridStroke`'s own alpha. Gridlines must read one
   * step BELOW the card border — the border is `divider`, so half of it —
   * without being dashed at data weight. Expressing the step as an opacity
   * rather than a second colour keeps it derived from the theme's divider
   * whatever form that takes (rgba, hex, or a CSS variable, which the colour
   * helpers cannot decompose).
   */
  gridOpacity: number;
}

export function getAxisStyles(theme: Theme, variant: ChartProps['variant'], fontSize: string): AxisTextStyles {
  const neon = variant === 'neon';
  const neonAccent = uiInk(theme).dataVizNeon.accent;
  return {
    axisStyle: {
      fontSize,
      fill: neon ? neonAccent : theme.palette.text.secondary,
      // Ticks are columns of digits: they have to line up between rows.
      fontVariantNumeric: 'tabular-nums',
    },
    gridStroke: neon ? alpha(neonAccent, 0.1) : theme.palette.divider,
    // The neon grid is already a 10%-alpha cyan; halving it again would erase it.
    gridOpacity: neon ? 1 : 0.5,
  };
}
