import type { AnchorRect, BoxSize } from './anchor-placement';
import { nodeOf, type AnchorSource, type MeasurableNode } from './use-anchored-panel.native';

/**
 * A mounted host view as a browser and React Native 0.82 hand it over: it knows
 * the view around it. An older one, or a caller's own object, does not.
 */
interface TreeNode extends MeasurableNode {
  parentNode?: TreeNode | null;
  contains?: (other: unknown) => boolean;
  /** Only the node of a `ScrollView` has it, on a device and in a browser. */
  getInnerViewRef?: unknown;
}

const hasNoBox = ({ x, y, width, height }: AnchorRect): boolean => [x, y, width, height].every((length) => length === 0);

/**
 * The scroll views around `node`, up to the first that is around `layer` too:
 * that one cuts neither from the other. On a device the screen that opened a
 * modal is around both.
 */
function scrollersAround(node: TreeNode, layer: object): TreeNode[] {
  const scrollers: TreeNode[] = [];
  for (let around = node.parentNode; around; around = around.parentNode) {
    if (around.getInnerViewRef === undefined) continue;
    if (around.contains?.(layer) === true) break;
    scrollers.push(around);
  }
  return scrollers;
}

function overlap(a: AnchorRect, b: AnchorRect): AnchorRect {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return { x, y, width: Math.min(a.x + a.width, b.x + b.width) - x, height: Math.min(a.y + a.height, b.y + b.height) - y };
}

/**
 * THE PART OF A VIEW THAT WHAT SCROLLS IT LEAVES IN VIEW, as a view to measure
 * itself, so that `useFollowedBoxes` reads it on each frame like any other.
 *
 * Its box is the anchor's, cut by the box of every scroll view between the
 * anchor and `layer`, where the caller draws, and then by the window. A length
 * below zero says how far out of view the anchor is. With no scroll view in
 * between it is the anchor's whole box, wherever that is.
 */
export function partInView(anchor: AnchorSource, layer: object, window: BoxSize): MeasurableNode {
  return {
    measureInWindow: (done) => {
      const node = nodeOf(anchor) as TreeNode | null;
      if (node === null) return;
      const scrollers = scrollersAround(node, layer);
      const views = [node, ...scrollers];
      const boxes = new Map<TreeNode, AnchorRect>();
      const take = (): void => {
        const all = [...boxes.values()];
        // One that is hidden says nothing of where the anchor is: the answer of a hidden view, then.
        if (all.some(hasNoBox)) return done(0, 0, 0, 0);
        const cuts = scrollers.length === 0 ? all : [...all, { x: 0, y: 0, ...window }];
        const { x, y, width, height } = cuts.reduce(overlap);
        done(x, y, width, height);
      };
      for (const view of views) {
        view.measureInWindow?.((x, y, width, height) => {
          boxes.set(view, { x, y, width, height });
          if (boxes.size === views.length) take();
        });
      }
    },
  };
}

/** Whether any of `anchor` is left in the part of it that is in view. One with no width or height is a line or a point. */
export function isInView(anchor: AnchorRect, part: AnchorRect): boolean {
  const left = (length: number, whole: number): boolean => (whole === 0 ? length >= 0 : length > 0);
  return left(part.width, anchor.width) && left(part.height, anchor.height);
}
