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
 * The elements' own attributes, as the native `Box` accepts them beside
 * `component` so one screen compiles for both renderers. Native draws none of
 * them: `component` and these reach no react-native prop.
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

/**
 * What native makes of a `component`: the props left for the `View` (the
 * element's own attributes taken out), and a heading's role and level for
 * `h1` to `h6`, unless the caller names a role of its own.
 */
export function nativeElement<P extends object>(
  component: unknown,
  rest: P,
): { rest: P; heading: { role?: 'heading'; 'aria-level'?: number; accessible?: true } } {
  if (typeof component !== 'string') return { rest, heading: {} };
  const own = NATIVE_ATTRIBUTE_NAMES[component as keyof NativeElementAttributes] ?? [];
  const kept = Object.fromEntries(Object.entries(rest).filter(([key]) => !own.includes(key))) as P;
  const level = HEADING.exec(component)?.[1];
  const named = 'role' in rest || 'accessibilityRole' in rest;
  return {
    rest: kept,
    // `accessible`: without it a `View` is no screen-reader element and its role is not read.
    heading: level === undefined || named ? {} : { role: 'heading', 'aria-level': Number(level), accessible: true },
  };
}
