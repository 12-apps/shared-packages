import * as React from 'react';
import { Text as RNText, type TextStyle } from 'react-native';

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
const isText = (child: React.ReactNode): child is string | number =>
  typeof child === 'string' || typeof child === 'number';

/**
 * Fragments are flattened first. A caller writing `<Alert><>{a} de {b}</></Alert>`
 * hands over ONE child, and `React.Children.toArray` does not look inside it —
 * so without this the fragment would reach React Native holding bare strings,
 * which throws "Text strings must be rendered within a <Text> component".
 *
 * `toArray` numbers each fragment's children from zero, so an element out of a
 * fragment takes the fragment's own key in front: two fragments never clash.
 * React escapes a caller's `:` in a key and follows its own with no dot, so the
 * `:.` of the join is in no other key.
 */
export function flatten(children: React.ReactNode, path = ''): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) return [child];
    const key = path === '' ? String(child.key) : `${path}:${child.key}`;
    if (child.type === React.Fragment) return flatten(child.props.children, key);
    return [path === '' ? child : React.cloneElement(child, { key })];
  });
}

/** Children that are text and nothing else, as the one sentence they read as; `null` when any is an element. */
export function plainText(children: React.ReactNode): string | null {
  const flat = flatten(children);
  return flat.every(isText) ? flat.join('') : null;
}

/** Draws one run of text children; `key` is the run's place among the slot's children. */
export type TextRunDrawer = (run: Array<string | number>, key: string) => React.ReactNode;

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

/**
 * `renderTextChildren` for a slot whose words a library `Text` draws (`<Text variant="body">`):
 * the same runs, each handed to `draw`, so a run reads exactly as the slot's plain string does.
 */
export function renderTextRuns(children: React.ReactNode, draw: TextRunDrawer): React.ReactNode {
  const out: React.ReactNode[] = [];
  let run: Array<string | number> = [];

  const flush = (): void => {
    if (run.length === 0) return;
    out.push(draw(run, `text-${out.length}`));
    run = [];
  };

  for (const child of flatten(children)) {
    if (isText(child)) {
      run.push(child);
      continue;
    }
    flush();
    out.push(child);
  }
  flush();

  return out;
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
