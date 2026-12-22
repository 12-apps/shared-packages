import * as React from 'react';

import type { AnchorRect } from './anchor-placement';
import type { MeasurableNode } from './use-anchored-panel.native';

/** The views to follow, by name. */
type Followed<K extends string> = Record<K, React.RefObject<MeasurableNode | null>>;

const hasSize = ({ x, y, width, height }: AnchorRect): boolean => [x, y, width, height].some((length) => length !== 0);

function isSame(a: AnchorRect | undefined, b: AnchorRect): boolean {
  return a !== undefined && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * WHERE SOME VIEWS ARE IN THE WINDOW, READ ON EVERY FRAME WHILE MOUNTED.
 *
 * Nothing tells a view that it moved: a scroll view two levels up, a banner
 * over it or a page zoomed by CSS move it with no event of its own. So what
 * must stay beside a moving view measures it on each frame, and renders only
 * when an answer differs from the last. `null` until every view has answered.
 *
 * Mount it with what it places, so nothing is measured once that is gone; an
 * answer that comes after that is dropped. A view that is not mounted yet is
 * asked again on the next frame. A device answers no box at all for a view it
 * hid: that one keeps the last box it had.
 */
export function useFollowedBoxes<K extends string>(views: Followed<K>): Record<K, AnchorRect> | null {
  const [boxes, setBoxes] = React.useState<Record<K, AnchorRect> | null>(null);
  const followed = React.useRef(views);
  followed.current = views;

  React.useEffect(() => {
    const latest: Partial<Record<K, AnchorRect>> = {};
    let live = true;
    let frame = 0;
    const take = (name: K, box: AnchorRect): void => {
      if (!live || isSame(latest[name], box)) return;
      if (latest[name] !== undefined && !hasSize(box)) return;
      latest[name] = box;
      const names = Object.keys(followed.current) as K[];
      if (names.every((each) => latest[each] !== undefined)) setBoxes({ ...latest } as Record<K, AnchorRect>);
    };
    const read = (): void => {
      for (const name of Object.keys(followed.current) as K[]) {
        followed.current[name].current?.measureInWindow?.((x, y, width, height) => take(name, { x, y, width, height }));
      }
      // Not once the answers are in: a browser never answers for a view that is gone.
      frame = requestAnimationFrame(read);
    };
    read();
    return () => {
      live = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  return boxes;
}
