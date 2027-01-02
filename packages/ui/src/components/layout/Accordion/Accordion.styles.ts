import type { Theme } from '@mui/material/styles/index.js';

import { fillAround } from '../../../tokens/page-around';
import { rem, rems } from '../../../tokens/relative';

import type { AccordionVariant } from './Accordion.base';
import {
  ACCORDION_BORDERED,
  ACCORDION_GLASS,
  ACCORDION_SEPARATED,
  ACCORDION_TRANSITION,
} from './Accordion.metrics';
import { panelPaint } from './Accordion.paint';

const BASE_TRANSITION = `all ${ACCORDION_TRANSITION.ms / 1000}s cubic-bezier(${ACCORDION_TRANSITION.bezier.join(', ')})`;

// Deliberately unannotated: the inferred union of literals assigns to MUI's
// `sx`, whereas a `CSSObject` return type does not survive being spread into it.
export const accordionVariantStyles = (theme: Theme, variant: AccordionVariant, disabled = false) => {
  const { glass, bordered, hovered } = panelPaint(theme);
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: glass.rest.ground,
        backdropFilter: `blur(${rem(theme, ACCORDION_GLASS.blurPx)}) saturate(180%)`,
        // On the fill of a `Box` the words are held on that fill, so the glass may neither strengthen it nor lay a veil on it.
        ...(fillAround(theme) ? { backdropFilter: `blur(${rem(theme, ACCORDION_GLASS.blurPx)})`, backgroundImage: 'none' } : {}),
        border: `1px solid ${glass.rest.line}`,
        borderRadius: theme.spacing(ACCORDION_GLASS.radiusUnits),
        transition: BASE_TRANSITION,
        '&:before': {
          display: 'none',
        },
        '&:hover': {
          backgroundColor: glass.hover.ground,
          border: `1px solid ${glass.hover.line}`,
          transform: `translateY(${rem(theme, -ACCORDION_GLASS.liftPx)})`,
          boxShadow: `${rems(theme, 0, ACCORDION_GLASS.shadow.offsetY, ACCORDION_GLASS.shadow.blurRadius)} ${glass.shadow}`,
        },
        '&.Mui-expanded': {
          backgroundColor: glass.expanded.ground,
          border: `1px solid ${glass.expanded.line}`,
        },
      };
    case 'bordered':
      return {
        border: `1px solid ${bordered.line}`,
        borderRadius: theme.spacing(ACCORDION_BORDERED.radiusUnits),
        transition: BASE_TRANSITION,
        '&:before': {
          display: 'none',
        },
        '&:not(:last-child)': {
          marginBottom: theme.spacing(ACCORDION_BORDERED.gapUnits),
        },
        '&:hover': {
          borderColor: bordered.marked,
          boxShadow: `${rems(theme, 0, 0, 0, ACCORDION_BORDERED.ring.spread)} ${bordered.ring}`,
        },
        '&.Mui-expanded': {
          borderColor: bordered.marked,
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
          backgroundColor: hovered(disabled),
        },
      };
  }
};
