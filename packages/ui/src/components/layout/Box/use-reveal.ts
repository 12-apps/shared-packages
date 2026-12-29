import * as React from 'react';

/**
 * `revealKey`, for both renderers: hands the box's node to `reveal` when it is
 * first drawn with a key, and each time the key changes. Without a key the
 * caller's own ref is what the box carries.
 */
export function useReveal<Node>(key: string | number | undefined, ref: React.ForwardedRef<Node>, reveal: (node: Node) => void): React.Ref<Node> {
  const element = React.useRef<Node | null>(null);
  const shown = React.useRef<string | number | undefined>(undefined);
  const both = React.useCallback(
    (node: Node | null) => {
      element.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  // On every render: what moves the box is the key alone, never a new `reveal`.
  React.useEffect(() => {
    if (key === shown.current) return;
    shown.current = key;
    if (key !== undefined && element.current) reveal(element.current);
  });
  return key === undefined ? ref : both;
}
