'use client';

import { Alert } from '@12-apps/ui/data-display/Alert';
import type { JSX } from 'react';

interface NoticeProps {
  /** `warning` when the person must act, never the error look: nothing failed. */
  readonly variant: 'warning' | 'info';
  readonly title?: string;
  readonly children: string;
  readonly dataTestId?: string;
}

/** A message of the charge's, announced when it appears. It holds nothing to press, so Tab passes it by. */
export function Notice({ variant, title, children, dataTestId }: NoticeProps): JSX.Element {
  return <Alert variant={variant} title={title} description={children} animate={false} tabIndex={-1} dataTestId={dataTestId} />;
}
