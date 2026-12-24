import { alpha } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';

import { inkOn } from '../../../tokens/hold-contrast';
import { pageAround } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';

import type { AccordionVariant } from './Accordion.base';
import {
  ACCORDION_BORDERED,
  ACCORDION_GLASS,
  ACCORDION_HOVER_ALPHA,
  ACCORDION_SEPARATED,
  ACCORDION_TRANSITION,
} from './Accordion.metrics';

const BASE_TRANSITION = `all ${ACCORDION_TRANSITION.ms / 1000}s cubic-bezier(${ACCORDION_TRANSITION.bezier.join(', ')})`;

/** The default panel under the pointer. Inside a filled surface the wash lies over the panel's paper, which its words are inked for. */
const hoverGround = (theme: Theme): string => {
  const wash = alpha(theme.palette.action.hover, ACCORDION_HOVER_ALPHA);
  return pageAround(theme) ? inkOn(wash, theme.palette.background.paper) : wash;
};

/** The see-through papers a glass panel paints: at rest, hovered and open. */
export const glassFills = (theme: Theme): string[] =>
  Object.values(ACCORDION_GLASS.background).map((share) => alpha(theme.palette.background.paper, share));

// Deliberately unannotated: the inferred union of literals assigns to MUI's
// `sx`, whereas a `CSSObject` return type does not survive being spread into it.
export const accordionVariantStyles = (theme: Theme, variant: AccordionVariant) => {
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: alpha(theme.palette.background.paper, ACCORDION_GLASS.background.rest),
        backdropFilter: `blur(${rem(theme, ACCORDION_GLASS.blurPx)}) saturate(180%)`,
        border: `1px solid ${alpha(theme.palette.primary.main, ACCORDION_GLASS.border.rest)}`,
        borderRadius: theme.spacing(ACCORDION_GLASS.radiusUnits),
        transition: BASE_TRANSITION,
        '&:before': {
          display: 'none',
        },
        '&:hover': {
          backgroundColor: alpha(theme.palette.background.paper, ACCORDION_GLASS.background.hover),
          border: `1px solid ${alpha(theme.palette.primary.main, ACCORDION_GLASS.border.hover)}`,
          transform: `translateY(${rem(theme, -ACCORDION_GLASS.liftPx)})`,
          boxShadow: `${rems(theme, 0, ACCORDION_GLASS.shadow.offsetY, ACCORDION_GLASS.shadow.blurRadius)} ${alpha(theme.palette.primary.main, ACCORDION_GLASS.shadow.alpha)}`,
        },
        '&.Mui-expanded': {
          backgroundColor: alpha(theme.palette.background.paper, ACCORDION_GLASS.background.expanded),
          border: `1px solid ${alpha(theme.palette.primary.main, ACCORDION_GLASS.border.expanded)}`,
        },
      };
    case 'bordered':
      return {
        border: `1px solid ${theme.palette.divider}`,
        borderRadius: theme.spacing(ACCORDION_BORDERED.radiusUnits),
        transition: BASE_TRANSITION,
        '&:before': {
          display: 'none',
        },
        '&:not(:last-child)': {
          marginBottom: theme.spacing(ACCORDION_BORDERED.gapUnits),
        },
        '&:hover': {
          borderColor: theme.palette.primary.main,
          boxShadow: `${rems(theme, 0, 0, 0, ACCORDION_BORDERED.ring.spread)} ${alpha(theme.palette.primary.main, ACCORDION_BORDERED.ring.alpha)}`,
        },
        '&.Mui-expanded': {
          borderColor: theme.palette.primary.main,
        },
      };
    case 'separated':
      return {
        boxShadow: theme.shadows[ACCORDION_SEPARATED.elevation.rest],
        borderRadius: theme.spacing(ACCORDION_SEPARATED.radiusUnits),
        transition: BASE_TRANSITION,
        '&:before': {
          display: 'none',
        },
        '&:not(:last-child)': {
          marginBottom: theme.spacing(ACCORDION_SEPARATED.gapUnits),
        },
        '&:hover': {
          boxShadow: theme.shadows[ACCORDION_SEPARATED.elevation.hover],
          transform: `translateY(${rem(theme, -ACCORDION_SEPARATED.liftPx.hover)})`,
        },
        '&.Mui-expanded': {
          boxShadow: theme.shadows[ACCORDION_SEPARATED.elevation.expanded],
          transform: `translateY(${rem(theme, -ACCORDION_SEPARATED.liftPx.expanded)})`,
        },
      };
    default:
      return {
        transition: BASE_TRANSITION,
        '&:hover': {
          backgroundColor: hoverGround(theme),
        },
      };
  }
};
