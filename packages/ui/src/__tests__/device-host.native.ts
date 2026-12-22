import { UIManager } from 'react-native';

/**
 * MEASURES AS A DEVICE DOES, NOT AS A BROWSER DOES.
 *
 * react-native-web measures any node against any other. React Native answers
 * for an ancestor (or the node itself) only and calls `onFail` for the rest,
 * so code that measures one sibling against another works in every browser and
 * never on a phone. Read in React Native 0.83.1 and 0.86.3:
 *
 * - `measureLayout` (`ReactCommon/react/renderer/dom/DOM.cpp`): fails for a
 *   node that is unmounted, not displayed, or not inside `relativeTo`, and
 *   leaves scroll offsets out;
 * - `measureInWindow` (same file): has no failure to report, and answers zeros;
 * - both answer before they return.
 */
type Answer = (x: number, y: number, width: number, height: number) => void;

/** The part of the DOM this reads: the native half of the package is checked without the DOM lib. */
interface HostNode {
  isConnected: boolean;
  parentElement: HostNode | null;
  ownerDocument: { defaultView: { getComputedStyle: (node: HostNode) => { display: string } } };
  scrollLeft: number;
  scrollTop: number;
  contains: (node: HostNode) => boolean;
  getBoundingClientRect: () => { left: number; top: number; width: number; height: number };
}

const laidOut = (node: HostNode): boolean => {
  for (let at: HostNode | null = node; at; at = at.parentElement) {
    if (at.ownerDocument.defaultView.getComputedStyle(at).display === 'none') return false;
  }
  return node.isConnected;
};

/** How far everything from `node` up to `ancestor`, that one included, is scrolled. */
const scrolledWithin = (node: HostNode, ancestor: HostNode): { x: number; y: number } => {
  const by = { x: 0, y: 0 };
  for (let at = node; at !== ancestor && at.parentElement; at = at.parentElement) {
    by.x += at.parentElement.scrollLeft;
    by.y += at.parentElement.scrollTop;
  }
  return by;
};

const device = {
  measureInWindow(node: HostNode, answer: Answer): void {
    if (!laidOut(node)) return answer(0, 0, 0, 0);
    const { left, top, width, height } = node.getBoundingClientRect();
    answer(left, top, width, height);
  },
  measureLayout(node: HostNode, relativeTo: HostNode, onFail: (() => void) | undefined, answer: Answer): void {
    if (!laidOut(node) || !relativeTo.contains(node)) return onFail?.();
    const at = node.getBoundingClientRect();
    const from = relativeTo.getBoundingClientRect();
    const by = scrolledWithin(node, relativeTo);
    answer(at.left - from.left + by.x, at.top - from.top + by.y, at.width, at.height);
  },
};

export function measureAsADeviceDoes(): void {
  Object.assign(UIManager, device);
}
