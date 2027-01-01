/** A domain row's own box: the section it is drawn in, and how a restored one comes back into view. */
import { useEffect, useState, type JSX, type ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';

import type { FocusPlace } from '../../lifecycle/react/focus-place';
import { useDomainsScreen, type TenantDomainItem } from './context';
import { domainName } from './records';

/**
 * A restored row takes the focus once the list shows it, and its own box brings it into view. `times` is that
 * box's key: it outlives `reveal`, which the card takes back at once, before the box could have moved.
 */
function useReveal(reveal: boolean, onRevealed: () => void, row: FocusPlace) {
  const [times, setTimes] = useState(0);
  useEffect(() => {
    if (!reveal) return;
    row.node()?.focus({ preventScroll: true });
    setTimes((before) => before + 1);
    onRevealed();
  }, [reveal, onRevealed, row]);
  return times;
}

/** The row's own box: a section named after its domain; a restored one comes into view and takes the focus. */
export function RowFrame({
  domain,
  place,
  reveal,
  onRevealed,
  children,
}: {
  domain: TenantDomainItem;
  /** The box itself, for what gives the focus to the row. */
  place: FocusPlace;
  reveal: boolean;
  onRevealed: () => void;
  children: ReactNode;
}): JSX.Element {
  const { copy } = useDomainsScreen();
  const times = useReveal(reveal, onRevealed, place);
  return (
    <Box
      ref={place.attach}
      component="section"
      tabIndex={-1}
      aria-label={domainName(domain, copy.pair)}
      bordered
      radius="1x"
      p={2}
      // Head first (its name and status), with room above it: on a narrow phone a restored row is taller than the screen.
      revealKey={times > 0 ? { key: times, align: 'start' } : undefined}
      scrollMarginTop={2}
      scrollMarginBottom={2}
      data-testid="domain-row"
    >
      {children}
    </Box>
  );
}
