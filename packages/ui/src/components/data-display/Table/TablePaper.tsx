import MuiTable, { type TableProps } from '@mui/material/Table/index.js';
import { styled, useTheme } from '@mui/material/styles/index.js';
import React from 'react';

import { tablePaint, tableStyles } from './Table.styles';
import type { TableDensity, TableStripeColor } from './Table.types';
import { OnPage } from '../../../platform/on-page';

interface TablePaint {
  customVariant?: string;
  glow?: boolean;
  pulse?: boolean;
  hoverable?: boolean;
  density?: TableDensity;
  stickyHeader?: boolean;
  stripeColor?: TableStripeColor;
  virtualised?: boolean;
  sectioned?: boolean;
  fixed?: boolean;
}

const PaintedTable = styled(MuiTable, {
  shouldForwardProp: (prop) =>
    !['customVariant', 'glow', 'pulse', 'hoverable', 'density', 'stickyHeader', 'stripeColor', 'virtualised', 'sectioned', 'fixed'].includes(prop as string) })<TablePaint>(({ theme, customVariant, glow, pulse, hoverable, density, stickyHeader, stripeColor = 'neutral', virtualised, sectioned, fixed }) => {
  return tableStyles({
    theme,
    customVariant,
    glow,
    pulse,
    hoverable,
    density,
    stickyHeader,
    stripeColor,
    virtualised,
    sectioned,
    fixed });
});

/** The table as its variant paints it: `default` and `striped` paint the page's paper, and the others let what lies around through. */
export const StyledTable = React.forwardRef<HTMLTableElement, TableProps & TablePaint>((props, ref) => (
  <OnPage {...tablePaint(useTheme(), props.customVariant)}>
    <PaintedTable {...props} ref={ref} />
  </OnPage>
));
StyledTable.displayName = 'StyledTable';
