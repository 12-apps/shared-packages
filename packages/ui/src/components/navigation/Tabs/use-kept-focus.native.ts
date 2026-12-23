import * as React from 'react';
import { Platform, type View } from 'react-native';

/** What a browser's node has and React Native's types leave out. */
interface WebNode {
  contains: (node: WebNode) => boolean;
  querySelectorAll: (selector: '*') => ArrayLike<WebNode>;
  focus: (options: { preventScroll: boolean }) => void;
  ownerDocument: { activeElement: unknown };
}
const asWebNode = (node: unknown): WebNode => node as WebNode;

interface Held {
  id: string;
  tab: View;
  /** Set when the focus is on something inside the tab, as its close button. */
  inside: { node: WebNode; index: number } | null;
}

export interface KeptFocus {
  /** The tab that has the focus itself; `null` while something inside it does. */
  focusedTab: () => string | null;
  onTabFocus: (id: string) => void;
  /** For the strip, which hears the focus of whatever is inside its tabs. */
  onFocusWithin: (target: unknown) => void;
  onBlur: (target: unknown) => void;
}

/**
 * KEEPS THE KEYBOARD FOCUS THROUGH A TURN.
 *
 * A strip that turns has new tabs, and the one that had the focus took it along.
 * The focus goes to the same place in the new tab: the tab, its close button, or
 * a control the consumer put in its icon. It is never taken when nothing in the
 * strip had it, nor for a tab or a control that went away before the turn.
 *
 * Inside a tab it is found by its position, which only a browser can tell.
 */
export function useKeptFocus(tabs: React.RefObject<Map<string, View>>, vertical: boolean): KeptFocus {
  const held = React.useRef<Held | null>(null);
  const axis = React.useRef(vertical);

  // After every commit: React silences the blur of a node it removes.
  React.useLayoutEffect(() => {
    const turned = axis.current !== vertical;
    axis.current = vertical;
    const last = held.current;
    if (last === null) return;
    const gone = last.inside !== null && !asWebNode(last.tab).contains(last.inside.node);
    const tab = tabs.current.get(last.id);
    if (tab === last.tab && !gone) return;
    held.current = null;
    if (!turned || gone || tab === undefined) return;
    const node = last.inside ? asWebNode(tab).querySelectorAll('*')[last.inside.index] : asWebNode(tab);
    // A browser scrolls the page to what it focuses. A device takes no options.
    node?.focus({ preventScroll: true });
  });

  const onTabFocus = (id: string): void => {
    const tab = tabs.current.get(id);
    held.current = tab ? { id, tab, inside: null } : null;
  };

  const onFocusWithin = (target: unknown): void => {
    if (Platform.OS !== 'web') return;
    const node = asWebNode(target);
    for (const [id, tab] of tabs.current) {
      const index = Array.from(asWebNode(tab).querySelectorAll('*')).indexOf(node);
      if (index >= 0) held.current = { id, tab, inside: { node, index } };
    }
  };

  return {
    focusedTab: () => (held.current?.inside === null ? held.current.id : null),
    onTabFocus,
    onFocusWithin,
    onBlur: (target) => {
      // A window that loses the focus blurs a control that still has it in the page.
      if (Platform.OS === 'web' && asWebNode(target).ownerDocument.activeElement === target) return;
      held.current = null;
    },
  };
}
