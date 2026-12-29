import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import React from 'react';
import { Legend, ResponsiveContainer, Tooltip } from 'recharts';
import { asPage } from '../../../platform/as-page';

import { rem, remPx, sxRem } from '../../../tokens/relative';

/**
 * Raw chart composables (Squire's ChartConfig pattern, MUI-themed): a
 * responsive container plus themed tooltip/legend content renderers. The
 * prop-driven `Chart` uses these internally; consumers building bespoke
 * Recharts compositions can reuse them directly.
 */

/** Recharts' Tooltip/Legend re-exported so bespoke compositions can pair them
 * with the themed content renderers below. */
export const ChartTooltip = Tooltip;
export const ChartLegend = Legend;

export interface ChartContainerProps {
  /**
   * A number of pixels (design px, drawn through the theme's type scale), or
   * a PERCENTAGE of the box this container is given.
   *
   * The difference is not cosmetic: Recharts sizes the chart from the number
   * when it is one and only MEASURES its own box when it is a percentage
   * (`calculateChartDimensions`). So a container stretched by its parent's
   * layout goes on drawing a 300px chart inside a 600px box — visibly, as
   * blank space under the plot — until the height is handed over as a percent.
   */
  height: number | `${number}%`;
  /** Design px when a number, through the type scale; a string is as given. */
  width?: number | string;
  responsive?: boolean;
  children: React.ReactElement;
  'data-testid'?: string;
}

/** Responsive wrapper for a Recharts chart element. */
export const ChartContainer: React.FC<ChartContainerProps> = ({
  height,
  width = '100%',
  responsive = true,
  children,
  'data-testid': dataTestId,
}) => {
  const theme = useTheme();
  if (!responsive) {
    const box = {
      width: typeof width === 'number' ? rem(theme, width) : width,
      height: typeof height === 'number' ? rem(theme, height) : height,
    };
    return (
      <Box sx={box} data-testid={dataTestId}>
        {children}
      </Box>
    );
  }
  // Recharts takes a number as px and only measures its box for a percentage.
  const plot = { height: typeof height === 'number' ? remPx(theme, height) : height };
  return (
    <ResponsiveContainer width="100%" {...plot} data-testid={dataTestId}>
      {children}
    </ResponsiveContainer>
  );
};

interface TooltipEntry {
  name?: string | number;
  value?: string | number;
  color?: string;
}

export interface ChartTooltipContentProps {
  active?: boolean;
  label?: string | number;
  payload?: TooltipEntry[];
  /** Formats numeric values (e.g. centavos → BRL). */
  valueFormatter?: (value: number) => string;
}

/** Theme-aware tooltip content (light/dark correct, semantic colors only). */
export const ChartTooltipContent = asPage(function ChartTooltipContent({
  active,
  label,
  payload,
  valueFormatter,
}: ChartTooltipContentProps) {
  const theme = useTheme();
  if (!active || !payload || payload.length === 0) return null;
  const formatValue = (value: TooltipEntry['value']): string | number => {
    if (typeof value === 'number' && valueFormatter) return valueFormatter(value);
    return value ?? '';
  };
  return (
    <Paper elevation={4} sx={{ px: 1.5, py: 1, border: `1px solid ${theme.palette.divider}` }}>
      {label !== undefined && label !== '' && (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
          {label}
        </Typography>
      )}
      {payload.map((entry, index) => (
        <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box
            component="span"
            sx={{ width: sxRem(10), height: sxRem(10), borderRadius: sxRem(2), backgroundColor: entry.color, flexShrink: 0 }}
          />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {entry.name}
          </Typography>
          <Typography variant="body2" sx={{ ml: 'auto', fontWeight: 600 }}>
            {formatValue(entry.value)}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
});

export interface ChartLegendContentProps {
  payload?: Array<{ value?: string | number; color?: string; payload?: { strokeDasharray?: string | number } }>;
}

/**
 * A legend entry's mark: the colour square, or — for a series drawn DASHED
 * (FUT-145, a comparison period) — a short dashed rule, so the legend tells the
 * two lines apart by more than their colour.
 */
function legendSwatchSx(color: string | undefined, dashed: boolean): SxProps<Theme> {
  const ink = color ?? 'currentColor';
  if (dashed) {
    return { width: sxRem(16), height: 0, borderTopWidth: sxRem(2), borderTopStyle: 'dashed', borderTopColor: ink, flexShrink: 0 };
  }
  return { width: sxRem(10), height: sxRem(10), borderRadius: sxRem(2), backgroundColor: color, flexShrink: 0 };
}

/** Theme-aware legend content matching the tooltip's swatch styling. */
export const ChartLegendContent: React.FC<ChartLegendContentProps> = ({ payload }) => {
  if (!payload || payload.length === 0) return null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 2, pt: 1 }}>
      {payload.map((entry, index) => (
        <Box key={index} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box
            component="span"
            data-legend-dashed={entry.payload?.strokeDasharray ? 'true' : undefined}
            sx={legendSwatchSx(entry.color, Boolean(entry.payload?.strokeDasharray))}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {entry.value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
};
