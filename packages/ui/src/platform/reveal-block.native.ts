import { keyboardTopNow, measure, mounted, nextFrame, scrollOn, type Field, type ScrollerNode, type Span } from './focused-field.native';
import { REVEAL_SETTLE_MS, revealDelta, type RevealInset, type RevealOptions } from '../utils/reveal-block.core';

/** What {@link followIn} adds. */
export interface FollowOptions extends RevealOptions {
  /** How long to follow the block while it settles, in ms. Default {@link REVEAL_SETTLE_MS}. */
  settleMs?: number;
  /** Views whose change of height runs the reveal again, usually the pinned bars the insets measure. */
  watch?: readonly (Field | null)[];
}

/** The scrollers around the block, from the innermost out, and how they are to be moved. */
export interface RevealIn {
  nodes: readonly (ScrollerNode | null)[];
  animated: boolean;
}

/** How often a block that is settling is measured, in ms: a device tells nobody that another view's size changed. */
const LOOK_EVERY_MS = 100;

function inset(value: RevealInset | undefined): number {
  const px = typeof value === 'function' ? value() : (value ?? 0);
  return Number.isFinite(px) && px > 0 ? px : 0;
}

/** Scrolls the nearest scroller with something to scroll, just enough for `block` to read whole. */
export async function revealIn({ nodes, animated }: RevealIn, block: Field, options: RevealOptions, wanted: () => boolean = () => true): Promise<void> {
  await nextFrame();
  const around = mounted(nodes);
  const [at, ...spans] = (await Promise.all([block, ...around.flatMap(({ node, content }) => [node, content])].map(measure))) as [Span, ...Span[]];
  if (at.height === 0 || !wanted()) return;
  const boxes = around.map(({ node }, index) => ({ node, box: spans[2 * index] as Span, content: spans[2 * index + 1] as Span }));
  const nearest = boxes.find(({ box, content }) => box.height > 0 && content.height > box.height);
  if (!nearest) return;
  const { node, box, content } = nearest;
  const view = {
    top: box.top + inset(options.topInset),
    bottom: Math.min(box.top + box.height - inset(options.bottomInset), keyboardTopNow() ?? Infinity),
  };
  scrollOn(node, { box, content }, revealDelta({ top: at.top, bottom: at.top + at.height }, view, options.gap), animated);
}

/** Reveals `block` now, and again each time it or a watched view changes height, until it has settled or the answer is called. */
export function followIn(where: RevealIn, block: Field, options: FollowOptions): () => void {
  const watched = [block, ...(options.watch ?? []).filter((view) => view !== null)];
  let following = true;
  let looking = false;
  let known = '';
  const look = async (): Promise<void> => {
    if (looking) return;
    looking = true;
    const heights = (await Promise.all(watched.map(measure))).map(({ height }) => height).join();
    looking = false;
    if (!following || heights === known) return;
    known = heights;
    await revealIn(where, block, options, () => following);
  };
  void look();
  const every = setInterval(() => void look(), LOOK_EVERY_MS);
  const stop = (): void => {
    following = false;
    clearInterval(every);
    clearTimeout(end);
  };
  const end = setTimeout(stop, options.settleMs ?? REVEAL_SETTLE_MS);
  return stop;
}
