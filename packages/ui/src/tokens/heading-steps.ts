import { cssLengthToPx, cssTrackingToEm } from './css-units';
import { HEADING_SCALE, type HeadingLevel } from './heading-scale';
import type { UiHeadingStep } from './type-tables';

const ROOT_FONT_PX = 16;

// `HEADING_SCALE` speaks CSS, the theme speaks numbers; `./css-units` is the
// one place that conversion is written.
export const HEADING_STEPS = /* @__PURE__ */ Object.fromEntries(
  /* @__PURE__ */ Object.entries(HEADING_SCALE).map(([level, metrics]) => [
    level,
    {
      fontSize: cssLengthToPx(metrics.fontSize, ROOT_FONT_PX),
      lineHeight: metrics.lineHeight,
      letterSpacing: cssTrackingToEm(metrics.letterSpacing),
      normalWeight: metrics.normalWeight,
    },
  ]),
) as Record<HeadingLevel, UiHeadingStep>;
