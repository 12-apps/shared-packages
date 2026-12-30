import * as React from 'react';

import type { BoxBaseProps } from './Box.base';
import { revealOf } from './box-reveal';

// The effect only touches the DOM, so on the server it never runs; `useEffect` there keeps React 18 quiet.
const useIsomorphicLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/**
 * Scrolls `element` to its end now, and again whenever its own height or its
 * content's height changes: a resize of the box or of a child, or a change of
 * the DOM under it. A change that moves neither height (a ripple, a checked
 * radio) leaves the person where they scrolled. Returns the teardown.
 */
function keepEnd(element: HTMLElement): () => void {
  let seen = '';
  const toEnd = (): void => {
    const size = `${element.scrollHeight}/${element.clientHeight}`;
    if (size === seen) return;
    seen = size;
    element.scrollTop = element.scrollHeight;
  };
  const resizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(toEnd);
  const watch = (): void => {
    resizes?.observe(element);
    for (const child of element.children) resizes?.observe(child);
  };
  const mutations = new MutationObserver(() => {
    watch();
    toEnd();
  });
  mutations.observe(element, { childList: true, subtree: true, characterData: true, attributes: true });
  watch();
  toEnd();
  return () => {
    resizes?.disconnect();
    mutations.disconnect();
  };
}

/**
 * The ref a web `Box` puts on its element: the caller's own, unless `keep`
 * (`scroll="end"`), when it also hands the element to {@link keepEnd}, or a
 * `revealKey`, when each new key brings the element into view.
 */
export function useKeptEnd(keep: boolean, ref: React.ForwardedRef<HTMLDivElement>, revealKey?: BoxBaseProps['revealKey']): React.Ref<HTMLDivElement> {
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const both = React.useCallback(
    (node: HTMLDivElement | null) => {
      setElement(node);
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  useIsomorphicLayoutEffect(() => (keep && element ? keepEnd(element) : undefined), [keep, element]);
  const { key, align } = revealOf(revealKey);
  // Kept apart from the effect below: what moves the box is the key alone, never another `align`.
  const block = React.useRef(align);
  React.useEffect(() => {
    block.current = align;
  }, [align]);
  // `?.()`: a test's DOM has no such method.
  React.useEffect(() => {
    if (key !== undefined) element?.scrollIntoView?.({ block: block.current });
  }, [element, key]);
  return keep || key !== undefined ? both : ref;
}
