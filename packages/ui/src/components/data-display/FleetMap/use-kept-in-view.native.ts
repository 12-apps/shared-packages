import * as React from 'react';
import type { ScrollView } from 'react-native';

/** Where each row sits inside the scrolling content, and what is on screen. */
export interface RosterGeometry {
  rows: Map<string, { y: number; height: number }>;
  offset: number;
  viewport: number;
  /** Whether this scroller has shown a selected row yet. */
  revealed: boolean;
}

/** What is known of a scroller that has just mounted. */
export const newGeometry = (): RosterGeometry => ({ rows: new Map(), offset: 0, viewport: 0, revealed: false });

/**
 * Keep the selected row visible INSIDE the roster — the same arithmetic the web
 * does with `scrollTop`, expressed in the only terms React Native has.
 *
 * The web reads `box.offsetTop - list.offsetTop` against `list.scrollTop` and
 * `list.clientHeight`. None of those exist here, so the three numbers are
 * gathered as they arrive: a row's `onLayout` gives its `y` inside the content
 * container (already relative to the list, which is what the web computes by
 * subtraction), the `ScrollView`'s own `onLayout` gives the viewport height,
 * and `onScroll` gives the offset. The comparison below is then line-for-line
 * the web's.
 *
 * `scrollTo` rather than react-native's `scrollToEnd`/`ScrollView.scrollIntoView`
 * for the same reason the web refuses `scrollIntoView({ block: 'nearest' })`:
 * this must move THIS list and nothing else. A native `ScrollView` cannot walk
 * its ancestors, so the hazard is smaller here — but the arithmetic is shared,
 * and two renderers agreeing by construction beats two agreeing by coincidence.
 *
 * Watches `position` as well as the id, because the roster re-sorts on every
 * poll: a rider who stays selected while their staleness moves them down the
 * list would otherwise slide out of view with the effect never re-running.
 *
 * A first load (`waiting`) takes the scroller away, and the one after it starts
 * at 0. The returned function is for its layouts: it shows the selected row
 * once, as soon as both are measured, and later layouts move nothing. `waiting`
 * is compared with the last one seen, because React runs layout effects again
 * when a Suspense boundary shows the same scroller again.
 */
export function useKeptInView(
  scroll: React.RefObject<ScrollView | null>,
  geometry: React.RefObject<RosterGeometry>,
  activeId: string | null,
  position: number,
  waiting: boolean,
): () => void {
  const seen = React.useRef(waiting);
  React.useLayoutEffect(() => {
    if (seen.current === waiting) return;
    seen.current = waiting;
    geometry.current = newGeometry();
  }, [geometry, waiting]);

  const reveal = React.useCallback(() => {
    if (activeId === null) return;
    const { rows, offset, viewport } = geometry.current;
    const row = rows.get(activeId);
    // Nothing has laid out yet on the first commit; the layouts re-run this.
    if (!row || viewport === 0) return;
    geometry.current.revealed = true;
    if (row.y < offset) {
      scroll.current?.scrollTo({ y: row.y, animated: false });
    } else if (row.y + row.height > offset + viewport) {
      scroll.current?.scrollTo({ y: row.y + row.height - viewport, animated: false });
    }
  }, [scroll, geometry, activeId]);

  React.useEffect(reveal, [reveal, position]);

  return () => {
    if (!geometry.current.revealed) reveal();
  };
}
