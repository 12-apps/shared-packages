/** What the warnings read of a box. */
export interface FlowUse {
  flow?: string;
  plain?: boolean;
  focusable?: boolean;
  component?: unknown;
  role?: unknown;
  'aria-label'?: unknown;
}

const PLAIN_ELEMENTS: readonly unknown[] = ['ul', 'ol', 'dl', 'fieldset'];
const BARE_ELEMENTS: readonly unknown[] = [undefined, 'div', 'span'];

/** What is wrong with a box's `flow` or `plain`, or `null`. */
export function flowMistake({ flow, plain, focusable, component, role, 'aria-label': label }: FlowUse): string | null {
  const means = !BARE_ELEMENTS.includes(component) || role !== undefined || label !== undefined || focusable === true;
  if (flow === 'none' && means) {
    return 'Box: `flow="none"` draws no box, so a browser may drop its role, its name and its focus. Use it on a `div` or a `span` that has none of them.';
  }
  if (plain && !PLAIN_ELEMENTS.includes(component)) {
    return 'Box: `plain` removes the default look of a `ul`, `ol`, `dl` or `fieldset`. It is not meant for another element.';
  }
  return null;
}

const said = new Set<string>();

/** Says each {@link flowMistake} once, for development: a production build never calls it. */
export function warnOfFlow(use: FlowUse): void {
  const mistake = flowMistake(use);
  if (mistake === null || said.has(mistake)) return;
  said.add(mistake);
  // eslint-disable-next-line no-console -- a config warning has no other channel.
  console.warn(mistake);
}
