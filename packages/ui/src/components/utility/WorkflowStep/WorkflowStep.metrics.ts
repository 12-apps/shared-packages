import type { WorkflowStepSize } from './WorkflowStep.base';

/**
 * THE NUMBERS BOTH RENDERERS DRAW WITH, in px. The web turns each into `rem`
 * and `theme.spacing`; the native build reads them as they are.
 */

/** The indicator's diameter per size. */
export const INDICATOR_SIZE: Record<WorkflowStepSize, number> = {
  xs: 20,
  sm: 24,
  md: 32,
  lg: 40,
  xl: 48,
};

export const indicatorSizeFor = (size?: WorkflowStepSize): number =>
  INDICATOR_SIZE[size as WorkflowStepSize] ?? INDICATOR_SIZE.md;

/** The digit inside the indicator. */
export const INDICATOR_FONT_SIZE = 12;
/** The step's title, and its description under it. */
export const TITLE_FONT_SIZE = 14;
export const DESCRIPTION_FONT_SIZE = 12;
/** The one 2px line: an outlined indicator's rim, the keyboard's ring and its offset, the connector's thickness. */
export const LINE_WIDTH = 2;
/** A disabled step, indicator and text alike. */
export const DISABLED_OPACITY = 0.5;
/** The `minimal` variant's quieter connector. */
export const MINIMAL_CONNECTOR_OPACITY = 0.6;
