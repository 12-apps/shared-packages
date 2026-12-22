/**
 * The elements a `Box`'s (or `Stack`'s) `component` is typed for: what only
 * shows or groups content. A control (`button`, `a`, `input`, `form`), an
 * `img` or an `svg` has a component of its own, not a layout box. No DOM type
 * is named here: the native build reads this file too.
 */
export type BoxElement =
  | 'div' | 'span' | 'p' | 'section' | 'article' | 'aside' | 'header' | 'footer' | 'main' | 'nav'
  | 'figure' | 'figcaption' | 'address' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
  | 'strong' | 'b' | 'em' | 'small' | 's' | 'mark' | 'code' | 'pre' | 'kbd' | 'output' | 'blockquote'
  | 'ul' | 'ol' | 'li' | 'dl' | 'dt' | 'dd' | 'label' | 'time' | 'fieldset' | 'legend' | 'details' | 'summary'
  | 'table' | 'caption' | 'colgroup' | 'col' | 'thead' | 'tbody' | 'tfoot' | 'tr' | 'td' | 'th';

/**
 * The element attributes the native `Box` accepts beside `component`: the ones
 * listed here, not every attribute web takes (`th`'s `title`, `output`'s
 * `htmlFor`, `fieldset`'s `name` and `details`' `onToggle` compile on web
 * only). Native draws none of them: `component` and these reach no
 * react-native prop.
 */
export interface NativeElementAttributes {
  label: { htmlFor?: string };
  time: { dateTime?: string };
  fieldset: { disabled?: boolean };
  details: { open?: boolean };
  blockquote: { cite?: string };
  ol: { start?: number; reversed?: boolean; type?: '1' | 'a' | 'A' | 'i' | 'I' };
  li: { value?: number };
  col: { span?: number };
  colgroup: { span?: number };
  td: { colSpan?: number; rowSpan?: number; headers?: string };
  th: { colSpan?: number; rowSpan?: number; headers?: string; scope?: string; abbr?: string };
}

const NATIVE_ATTRIBUTE_NAMES: Record<keyof NativeElementAttributes, readonly string[]> = {
  label: ['htmlFor'],
  time: ['dateTime'],
  fieldset: ['disabled'],
  details: ['open'],
  blockquote: ['cite'],
  ol: ['start', 'reversed', 'type'],
  li: ['value'],
  col: ['span'],
  colgroup: ['span'],
  td: ['colSpan', 'rowSpan', 'headers'],
  th: ['colSpan', 'rowSpan', 'headers', 'scope', 'abbr'],
};

const HEADING = /^h([1-6])$/u;

const ROLE_PROPS = ['role', 'accessibilityRole'];

/**
 * What native makes of a `component`: the props left for the `View` (the
 * element's own attributes taken out), and a heading's role and level for
 * `h1` to `h6`, unless the caller names a role of its own (`undefined` names
 * none, and is taken out too, so it cannot overwrite the heading's).
 *
 * Never `accessible`: on iOS that makes the box one VoiceOver element and
 * hides the controls inside it. A heading of text alone may pass it.
 */
export function nativeElement<P extends object>(
  component: unknown,
  rest: P,
): { rest: P; heading: { role?: 'heading'; 'aria-level'?: number } } {
  if (typeof component !== 'string') return { rest, heading: {} };
  const own = NATIVE_ATTRIBUTE_NAMES[component as keyof NativeElementAttributes] ?? [];
  const kept = Object.fromEntries(
    Object.entries(rest).filter(([key, value]) => !own.includes(key) && !(ROLE_PROPS.includes(key) && value === undefined)),
  );
  const level = HEADING.exec(component)?.[1];
  const named = ROLE_PROPS.some((key) => key in kept);
  return {
    rest: kept as P,
    heading: level === undefined || named ? {} : { role: 'heading', 'aria-level': Number(level) },
  };
}
