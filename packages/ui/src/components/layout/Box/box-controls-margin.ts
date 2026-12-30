import type { BoxBaseProps, BoxScrollMargin } from './Box.base';
import type { UiTheme } from '../../../tokens/theme';

/** What a person tabs to: the focus brings one of these into view, never the box around it. */
const CONTROLS = 'button, a, input, select, textarea, [tabindex]';

const written = (margin: BoxScrollMargin | undefined, theme: UiTheme): string | undefined =>
  typeof margin === 'number' ? `${theme.spacing(margin)}px` : margin;

/**
 * `controlsScrollMargin` (web): the scroll margins on every control inside the
 * box. Both halves of the selector are `:where`, which weighs nothing, so a
 * control's own `scrollMarginTop` wins however the two rules are ordered. The
 * `*` in front is needed: a key that starts with `:` gets the box's class put
 * before it, and then weighs as much as the control's own rule.
 */
export const controlsMarginSx = (margins: BoxBaseProps['controlsScrollMargin'], theme: UiTheme) =>
  margins && {
    [`*:where(&) :where(${CONTROLS})`]: { scrollMarginTop: written(margins.top, theme), scrollMarginBottom: written(margins.bottom, theme) },
  };
