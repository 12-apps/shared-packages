import * as React from 'react';

/**
 * CONSECUTIVE TEXT CHILDREN AS RUNS, with no renderer in it.
 *
 * Both renderers cut children the same way: native draws each run as a `Text`
 * (`text-children.tsx`), and the web's one-line button label wraps each run in
 * the span that ends it in an ellipsis (`Button.label.tsx`).
 */

/** A string or a number: what a run is made of. */
export const isText = (child: React.ReactNode): child is string | number =>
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
