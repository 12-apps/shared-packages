import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type { BoxBaseProps, BoxScrollMargin } from './Box.base';
import type { UiTheme } from '../../../tokens/theme';

/** What a person tabs to: the focus brings one of these into view, never the box around it. */
const CONTROLS = 'button, a, input, select, textarea, [tabindex]';

const written = (margin: BoxScrollMargin, theme: UiTheme): string =>
  typeof margin === 'number' ? `${theme.spacing(margin)}px` : margin;

/**
 * `controlsScrollMargin` (web): the scroll margins on every control inside the
 * box. Both halves of the selector are `:where`, which weighs nothing, so a
 * control's own `scrollMarginTop` wins however the two rules are ordered. The
 * `*` in front is needed: a key that starts with `:` gets the box's class put
 * before it, and then weighs as much as the control's own rule.
 */
export function controlsMarginSx(margins: BoxBaseProps['controlsScrollMargin'], theme: UiTheme): SxProps<Theme>[] {
  const { top, bottom } = margins ?? {};
  if (top === undefined && bottom === undefined) return [];
  return [{
    [`*:where(&) :where(${CONTROLS})`]: {
      ...(top === undefined ? {} : { scrollMarginTop: written(top, theme) }),
      ...(bottom === undefined ? {} : { scrollMarginBottom: written(bottom, theme) }),
    },
  }];
}
