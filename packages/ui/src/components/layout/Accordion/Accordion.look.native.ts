import type { TextStyle, ViewStyle } from 'react-native';

import type { AccordionVariant } from './Accordion.base';
import {
  ACCORDION_ACTIONS,
  ACCORDION_BORDERED,
  ACCORDION_DETAILS,
  ACCORDION_GLASS,
  ACCORDION_HAIRLINE,
  ACCORDION_HOVER_ALPHA,
  ACCORDION_MUI,
  ACCORDION_RULE_ALPHA,
  ACCORDION_SEPARATED,
  ACCORDION_SUMMARY,
  hoveredPanel,
} from './Accordion.metrics';
import { alpha } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { markOnPaper } from '../../../tokens/words-on-fill';

/** What a panel's paint depends on. `pressed` stands in for the web's hover. */
export interface AccordionState {
  expanded: boolean;
  pressed: boolean;
  disabled: boolean;
}

/** One variant's paint: at rest, then what a press and then the open state lay over it. */
interface VariantLook {
  rest: ViewStyle;
  pressed: ViewStyle;
  expanded: ViewStyle | null;
}

const elevated = (step: keyof typeof ELEVATION_SHADOWS): ViewStyle => ({ boxShadow: ELEVATION_SHADOWS[step] });

function glassLook(theme: UiTheme): VariantLook {
  const { primary, background } = theme.palette;
  const { shadow } = ACCORDION_GLASS;
  const step = (state: 'rest' | 'hover' | 'expanded'): ViewStyle => ({
    backgroundColor: alpha(background.paper, ACCORDION_GLASS.background[state]),
    borderColor: alpha(primary.main, ACCORDION_GLASS.border[state]),
  });
  return {
    rest: {
      ...elevated(1),
      ...step('rest'),
      borderWidth: ACCORDION_HAIRLINE,
      borderRadius: theme.spacing(ACCORDION_GLASS.radiusUnits),
    },
    pressed: { ...step('hover'), boxShadow: drop(shadow.offsetY, shadow.blurRadius, alpha(primary.main, shadow.alpha)) },
    expanded: step('expanded'),
  };
}

function borderedLook(theme: UiTheme): VariantLook {
  const { primary, divider, background } = theme.palette;
  const { ring } = ACCORDION_BORDERED;
  const halo = { offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: ring.spread, color: alpha(primary.main, ring.alpha) };
  return {
    rest: {
      ...elevated(1),
      backgroundColor: background.paper,
      borderWidth: ACCORDION_HAIRLINE,
      borderColor: divider,
      borderRadius: theme.spacing(ACCORDION_BORDERED.radiusUnits),
      marginBottom: theme.spacing(ACCORDION_BORDERED.gapUnits),
    },
    pressed: { borderColor: primary.main, boxShadow: [halo] },
    expanded: { borderColor: primary.main },
  };
}

function separatedLook(theme: UiTheme): VariantLook {
  const { elevation: step, liftPx } = ACCORDION_SEPARATED;
  return {
    rest: {
      ...elevated(step.rest),
      backgroundColor: theme.palette.background.paper,
      borderRadius: theme.spacing(ACCORDION_SEPARATED.radiusUnits),
      marginBottom: theme.spacing(ACCORDION_SEPARATED.gapUnits),
    },
    pressed: elevated(step.hover),
    expanded: { ...elevated(step.expanded), transform: [{ translateY: -liftPx.expanded }] },
  };
}

function defaultLook(theme: UiTheme): VariantLook {
  return {
    rest: { ...elevated(1), backgroundColor: theme.palette.background.paper, borderRadius: theme.radius.md },
    pressed: { backgroundColor: hoveredPanel(theme, false) },
    expanded: null,
  };
}

const VARIANT_LOOK: Record<AccordionVariant, (theme: UiTheme) => VariantLook> = {
  default: defaultLook,
  glass: glassLook,
  bordered: borderedLook,
  separated: separatedLook,
};

/**
 * The panel, laid in the order the web's selectors win. MUI's disabled ground
 * beats a variant's ground at rest and loses to its open one, which only
 * `glass` has.
 */
export function accordionLook(theme: UiTheme, variant: AccordionVariant, state: AccordionState): ViewStyle {
  const look = VARIANT_LOOK[variant](theme);
  return {
    ...look.rest,
    ...(state.pressed ? look.pressed : null),
    ...(state.disabled ? { backgroundColor: theme.palette.action.disabledBackground } : null),
    ...(state.expanded ? look.expanded : null),
  };
}

/** `roomy` is the taller header of an open panel that keeps its gutters. */
export function summaryLook(theme: UiTheme, state: AccordionState & { roomy: boolean; focusVisible: boolean }): ViewStyle {
  const { focusRing, minHeight } = ACCORDION_SUMMARY;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: state.roomy ? ACCORDION_MUI.expandedMinHeight : minHeight,
    paddingHorizontal: ACCORDION_MUI.paddingX,
    ...(state.disabled ? { opacity: ACCORDION_MUI.disabledOpacity } : null),
    ...(state.focusVisible
      ? {
          backgroundColor: theme.palette.action.focus,
          outlineStyle: 'solid',
          outlineWidth: focusRing.width,
          outlineOffset: focusRing.offset,
          outlineColor: theme.palette.primary.main,
        }
      : null),
    ...(state.pressed ? { backgroundColor: alpha(theme.palette.action.hover, ACCORDION_HOVER_ALPHA) } : null),
  };
}

/**
 * The header's content. MUI lays it out as a row; a text in a native row does
 * not wrap unless it may shrink, so a lone child is a column's, which wraps it.
 */
export function summaryContentLook(roomy: boolean, childCount: number): ViewStyle {
  const { contentMarginY } = ACCORDION_MUI;
  return {
    flex: 1,
    minWidth: 0,
    marginVertical: roomy ? contentMarginY.expanded : contentMarginY.rest,
    ...(childCount > 1 ? { flexDirection: 'row' } : { alignItems: 'flex-start' }),
  };
}

/** The icon's ink: `primary` while open or pressed. */
export const iconInk = (theme: UiTheme, state: AccordionState): string =>
  state.expanded || state.pressed ? markOnPaper(theme, theme.palette.primary.main, ACCORDION_HOVER_ALPHA) : theme.palette.text.secondary;

const ruleLook = (theme: UiTheme): ViewStyle => ({
  borderTopWidth: ACCORDION_HAIRLINE,
  borderTopColor: alpha(theme.palette.divider, ACCORDION_RULE_ALPHA),
});

export const detailsLook = (theme: UiTheme): ViewStyle => ({
  ...ruleLook(theme),
  paddingTop: theme.spacing(ACCORDION_DETAILS.paddingTopUnits),
  paddingBottom: theme.spacing(ACCORDION_DETAILS.paddingBottomUnits),
  paddingHorizontal: ACCORDION_MUI.paddingX,
});

export const actionsLook = (theme: UiTheme, disableSpacing: boolean): ViewStyle => ({
  ...ruleLook(theme),
  flexDirection: 'row',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: disableSpacing ? 0 : ACCORDION_MUI.actionsGap,
  paddingVertical: theme.spacing(ACCORDION_ACTIONS.paddingYUnits),
  paddingHorizontal: theme.spacing(ACCORDION_ACTIONS.paddingXUnits),
  backgroundColor: alpha(theme.palette.background.paper, ACCORDION_ACTIONS.backgroundAlpha),
});

/** A bare string in any part, in MUI's `body1`. */
export const accordionTextLook = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: theme.palette.text.primary,
  flexShrink: 1,
});
