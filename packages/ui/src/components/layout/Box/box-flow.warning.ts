import { actingProps } from './box-flow-acts';

/** What the warnings read of a box. */
export interface FlowUse {
  flow?: string;
  plain?: boolean;
  focusable?: boolean;
  component?: unknown;
  role?: unknown;
  'aria-label'?: unknown;
  'aria-labelledby'?: unknown;
  tabIndex?: unknown;
  onLayout?: unknown;
}

const PLAIN_ELEMENTS: readonly unknown[] = ['ul', 'ol', 'dl', 'fieldset'];
/** What still works on a phone, where `flow="none"` leaves no native view: what goes on each child, a `below`, and the events that rise through React. */
const ON_A_PHONE = ['inert', 'below', 'style', 'component', 'aria-hidden', 'accessibilityElementsHidden', 'importantForAccessibility', 'pointerEvents'];
const NEEDS_A_VIEW = /^on(?:Layout|Accessibility|MagicTap)/u;
const worksOnAPhone = (key: string): boolean => ON_A_PHONE.includes(key) || (/^on[A-Z]/u.test(key) && !NEEDS_A_VIEW.test(key));

const NAMED = ['role', 'aria-label', 'aria-labelledby', 'tabIndex'] as const;
const BARE_ELEMENTS: readonly unknown[] = [undefined, 'div', 'span'];

/** What is wrong with a box's `flow` or `plain`, or `null`. */
export function flowMistake(use: FlowUse): string | null {
  const { flow, plain, focusable, component } = use;
  const means = !BARE_ELEMENTS.includes(component) || focusable === true || NAMED.some((key) => use[key] !== undefined);
  if (flow === 'none' && means) {
    return 'Box: `flow="none"` draws no box, so a browser or a phone may drop its role, its name and its focus. Use it on a `div` or a `span` that has none of them.';
  }
  if (plain && !PLAIN_ELEMENTS.includes(component)) {
    return 'Box: `plain` removes the default look of a `ul`, `ol`, `dl` or `fieldset`. It is not meant for another element.';
  }
  return null;
}

const said = new Set<string>();

/** Says each {@link flowMistake} once, for development: a production build never calls it. */
export function warnOfFlow(use: FlowUse): void {
  sayOnce(flowMistake(use));
}

/** What a phone cannot do for a box with `flow="none"`, or `null`. */
export function nativeFlowLoss(use: FlowUse): string | null {
  const lost = use.flow === 'none' ? actingProps(use).filter((key) => !worksOnAPhone(key)) : [];
  if (lost.length === 0) return null;
  return `Box: \`flow="none"\` leaves no view on a phone, so nothing there reads ${lost.map((key) => `\`${key}\``).join(', ')}. Put it on a child, or on a box that is drawn.`;
}

/** Native: the {@link nativeFlowLoss}, which names each prop, else the {@link flowMistake}. */
export function warnOfNativeFlow(use: FlowUse): void {
  sayOnce(nativeFlowLoss(use) ?? flowMistake(use));
}

function sayOnce(mistake: string | null): void {
  if (mistake === null || said.has(mistake)) return;
  said.add(mistake);
  // eslint-disable-next-line no-console -- a config warning has no other channel.
  console.warn(mistake);
}
