import * as React from 'react';

import type { NavigateFunction, NavigateOptions, NavigationBinding } from './Link.base';
import { NavigationProvider } from './navigation-context';
import { Stack } from '../../layout/Stack';
import { Text } from '../../typography/Text';

/** A stand-in host router: it records where the app was sent instead of moving. */
export function RecordingRouter({ children }: { children: React.ReactNode }) {
  const [last, setLast] = React.useState('nowhere yet');
  const binding = React.useMemo<NavigationBinding>(() => {
    const navigate = ((to: string | number, options?: NavigateOptions) =>
      setLast(`${options?.replace ? 'replaced with' : 'pushed'} ${to}`)) as NavigateFunction;
    return {
      useNavigate: () => navigate,
      useLocation: () => ({ pathname: '/', search: '', hash: '' }),
      useParams: () => ({}),
      useHref: (to) => `/app${to}`,
      openExternal: (url) => setLast(`opened ${url}`),
    };
  }, []);
  return (
    <NavigationProvider binding={binding}>
      <Stack gap={1}>
        {children}
        <Text dataTestId="router-last">{last}</Text>
      </Stack>
    </NavigationProvider>
  );
}
