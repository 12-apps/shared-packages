import * as React from 'react';

import type { LinkPort } from './Link.base';
import { LinkPortProvider } from './Link.port';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';

/** A stand-in host router: it records where the app was sent instead of moving. */
export function RecordingRouter({ children }: { children: React.ReactNode }) {
  const [last, setLast] = React.useState('nowhere yet');
  const port = React.useMemo<LinkPort>(
    () => ({
      navigate: (to, { replace }) => setLast(`${replace ? 'replaced with' : 'pushed'} ${to}`),
      href: (to) => `/app${to}`,
      openExternal: (url) => setLast(`opened ${url}`),
    }),
    [],
  );
  return (
    <LinkPortProvider port={port}>
      <Stack gap={1}>
        {children}
        <Text dataTestId="router-last">{last}</Text>
      </Stack>
    </LinkPortProvider>
  );
}
