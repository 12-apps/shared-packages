'use client';

import { useEffect, useRef, type JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Box } from '@12-apps/ui/layout/Box';

import type { RefusalAction } from './team-screen-parts';
import type { RbacRefusal } from './transport';

/**
 * Why a dialog's write was refused, at the top of that dialog (FUT-3137,
 * FUT-2434). The submit sits under the role list, so the content is usually
 * scrolled to the bottom when the answer lands; the alert brings itself into
 * view, or it would be as unseen as the page banner behind the modal it
 * replaces.
 */
export function RefusalAlert({
  title,
  refusal,
  action,
  testId,
}: {
  /** Absent when the sentence says it all. */
  title?: string | undefined;
  refusal: RbacRefusal;
  action?: RefusalAction;
  testId: string;
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Optional: a host's jsdom has none, and a throw here would unmount the screen.
    ref.current?.scrollIntoView?.({ block: 'nearest' });
    // Every refusal is a new object, so a second identical one scrolls again.
  }, [refusal]);
  const way = action?.(refusal);
  return (
    // The margin keeps the alert's edge off the scroller's when it scrolls up.
    <Box ref={ref} mb={2} scrollMarginTop={2}>
      <Alert variant="danger" title={title} description={refusal.error} data-testid={testId}>
        {way ? <Box mt={1}>{way}</Box> : null}
      </Alert>
    </Box>
  );
}
