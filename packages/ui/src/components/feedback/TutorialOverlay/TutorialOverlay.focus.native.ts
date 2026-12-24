import * as React from 'react';
import type { View } from 'react-native';

import { focusControl, holdsFocus, tabStopsIn, type PageElement } from '../../../platform/page-focus.native';
import { hearPageKeys, type WebKeyEvent } from '../../../platform/web-keys';

/** The card on show in the layer: the one that says it is hidden is still being placed, and takes no focus. */
function shownCard(layer: PageElement): PageElement | undefined {
  return [...layer.querySelectorAll('[role="dialog"]')].find((card) => !card.matches('[aria-hidden="true"]'));
}

/** Tab alone or with Shift: another modifier is the browser's or the system's. */
const isTab = (event: WebKeyEvent): boolean => event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey;

/**
 * In a browser (react-native-web), while the tour blocks the page, Tab and
 * Shift+Tab go round the card's controls and never out to the page: past the
 * last comes the first, before the first the last, and a focus left outside the
 * card (a press on the dimmed page) comes back in at the first or the last.
 *
 * The tour is drawn through `Portal`, not react-native-web's `Modal`, so that a
 * click-through tour leaves the page usable; the hold is asked for only when the
 * page is blocked. A device has no page keys: nothing runs there.
 */
export function useHeldFocus(layerRef: React.RefObject<View | null>, holds: boolean): void {
  React.useEffect(() => {
    if (!holds) return undefined;
    return hearPageKeys((event) => {
      if (!isTab(event)) return;
      const layer = layerRef.current as unknown as PageElement | null;
      const card = layer?.querySelectorAll ? shownCard(layer) : undefined;
      const stops = card ? tabStopsIn(card) : [];
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!card || !first || !last) return;
      const leaving = event.shiftKey ? first : last;
      if (holdsFocus(card) && card.ownerDocument.activeElement !== leaving) return;
      event.preventDefault();
      focusControl(event.shiftKey ? last : first);
    });
  }, [holds, layerRef]);
}
