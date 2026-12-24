import type { TabsProps } from './Tabs.types';

/**
 * The `scrollButtons` value handed to MUI (FUT-4408).
 *
 * A strip that does not scroll has no buttons. A scrollable one honours the
 * host: `false` drops the buttons entirely (the host may draw its own, or let
 * the strip be swiped), `true` keeps them on whether or not the row overflows,
 * and `'auto'` — the default — shows them while it does.
 *
 * The legacy strings `'desktop'`, `'on'` and `'off'` keep resolving to
 * `'auto'`, exactly as they always have: hosts already pass them (one passes
 * `'off'` on a scrollable strip and gets buttons today), so giving them a new
 * meaning in a patch release would move existing screens. They are deprecated
 * in `TabsProps`; a host that wants none passes `false`.
 */
export const resolveScrollButtons = (
  scrollable: boolean | undefined,
  scrollButtons: TabsProps['scrollButtons'],
): 'auto' | boolean => {
  if (!scrollable) return false;
  if (typeof scrollButtons === 'boolean') return scrollButtons;
  return 'auto';
};
