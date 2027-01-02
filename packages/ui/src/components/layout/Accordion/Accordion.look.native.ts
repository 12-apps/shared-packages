import type { TextStyle, ViewStyle } from 'react-native';

import type { AccordionVariant } from './Accordion.base';
import {
  ACCORDION_ACTIONS,
  ACCORDION_BORDERED,
  ACCORDION_DETAILS,
  ACCORDION_GLASS,
  ACCORDION_HAIRLINE,
  ACCORDION_MUI,
  ACCORDION_SEPARATED,
  ACCORDION_SUMMARY,
} from './Accordion.metrics';
import { actionsPaint, headerPaint, panelPaint, ruleInk } from './Accordion.paint';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { drop } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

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
  const { glass } = panelPaint(theme);
  const { shadow } = ACCORDION_GLASS;
  const step = (state: 'rest' | 'hover' | 'expanded'): ViewStyle => ({
    backgroundColor: glass[state].ground,
    borderColor: glass[state].line,
  });
  return {
    rest: {
      ...elevated(1),
      ...step('rest'),
      borderWidth: ACCORDION_HAIRLINE,
      borderRadius: theme.spacing(ACCORDION_GLASS.radiusUnits),
    },
    pressed: { ...step('hover'), boxShadow: drop(shadow.offsetY, shadow.blurRadius, glass.shadow) },
    expanded: step('expanded'),
  };
}

function borderedLook(theme: UiTheme): VariantLook {
  const { line, marked, ring } = panelPaint(theme).bordered;
  const halo = { offsetX: 0, offsetY: 0, blurRadius: 0, spreadDistance: ACCORDION_BORDERED.ring.spread, color: ring };
  return {
    rest: {
      ...elevated(1),
      backgroundColor: theme.palette.background.paper,
      borderWidth: ACCORDION_HAIRLINE,
      borderColor: line,
      borderRadius: theme.spacing(ACCORDION_BORDERED.radiusUnits),
      marginBottom: theme.spacing(ACCORDION_BORDERED.gapUnits),
    },
    pressed: { borderColor: marked, boxShadow: [halo] },
    expanded: { borderColor: marked },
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
    pressed: { backgroundColor: panelPaint(theme).hovered(false) },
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
export function summaryLook(theme: UiTheme, state: AccordionState & { roomy: boolean; focusVisible?: boolean }): ViewStyle {
  const { focusRing, minHeight } = ACCORDION_SUMMARY;
  const { focus, hover } = headerPaint(theme);
  return {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: state.roomy ? ACCORDION_MUI.expandedMinHeight : minHeight,
    paddingHorizontal: ACCORDION_MUI.paddingX,
    ...(state.disabled ? { opacity: ACCORDION_MUI.disabledOpacity } : null),
    ...(state.focusVisible
      ? {
          backgroundColor: focus.ground,
          outlineStyle: 'solid',
          outlineWidth: focusRing.width,
          outlineOffset: focusRing.offset,
          outlineColor: focus.ring,
        }
      : null),
    ...(state.pressed ? { backgroundColor: hover.ground } : null),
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

/** The icon's ink: `primary` while open or pressed. A press lays its own wash over a focused header's ground. */
export const iconInk = (theme: UiTheme, state: AccordionState & { focusVisible?: boolean }): string => {
  const paint = headerPaint(theme);
  if (state.pressed) return paint.hover.marked;
  const { marked, icon } = state.focusVisible ? paint.focus : paint;
  return state.expanded ? marked : icon;
};

const ruleLook = (theme: UiTheme): ViewStyle => ({
  borderTopWidth: ACCORDION_HAIRLINE,
  borderTopColor: ruleInk(theme),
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
  backgroundColor: actionsPaint(theme).ground,
});

/** The ink of a header's words: the panel's `words`, or the ones a press or a focus is read on. */
export const headerInk = (theme: UiTheme, words: string, state: AccordionState & { focusVisible?: boolean }): string => {
  const { hover, focus } = headerPaint(theme);
  if (state.pressed) return hover.ink;
  return state.focusVisible ? focus.ink : words;
};

/** A bare string in any part, in MUI's `body1` and the panel's `ink`. */
export const accordionTextLook = (theme: UiTheme, ink: string): TextStyle => ({
  ...muiTypeStyle(theme, 'body1'),
  color: ink,
  flexShrink: 1,
});
