import * as React from 'react';
import { Text as RNText, type TextStyle } from 'react-native';

import { isText, renderTextRuns } from './text-runs';

export { flatten, plainText, renderTextRuns, type TextRunDrawer } from './text-runs';

/**
 * FREE-FORM CHILDREN, FLOWING AS THE WEB FLOWS THEM.
 *
 * `<Alert>O total é {total}.</Alert>` is THREE children — a string, a number
 * and another string. The web lays them out inline, as one sentence. React
 * Native has no inline text outside a `Text`, so a native component has to
 * wrap them; wrapping each child on its own puts every fragment on its own
 * line, which is what the harness caught: an alert body reading
 *
 *     O corpo do alerta na variante
 *     success
 *     .
 *
 * So CONSECUTIVE text children are grouped into one `Text` — the run flows as
 * a sentence — and any element child ends the run and renders as given, the
 * way a block element interrupts a paragraph on the web.
 */
export function renderTextChildren(
  children: React.ReactNode,
  style: TextStyle,
  /** Passed to each run, for a surface that clips rather than wraps (a button label). */
  numberOfLines?: number,
  /** Passed to each run, for a fixed-height surface whose text may grow only so far (a virtual row's cell). */
  maxFontSizeMultiplier?: number,
): React.ReactNode {
  return renderTextRuns(children, (run, key) => (
    <RNText key={key} style={style} numberOfLines={numberOfLines} maxFontSizeMultiplier={maxFontSizeMultiplier}>
      {run}
    </RNText>
  ));
}

/** The words in `children`, elements and fragments included, for a place that takes a string (an accessibility label). */
export function textContent(children: React.ReactNode): string {
  return React.Children.toArray(children)
    .map((child) => {
      if (isText(child)) return String(child);
      return React.isValidElement<{ children?: React.ReactNode }>(child) ? textContent(child.props.children) : '';
    })
    .join('');
}
