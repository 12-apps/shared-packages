import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import type { NavigationBinding, NavigationLocation } from './Link.types';
import { NavigationProvider, useSearchParams } from './navigation-context';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

/**
 * `useSearchParams` over a router held in memory: the filter buttons write the
 * query through the bound `navigate`, the readout reads it back. A host binds
 * its own router the same way (`Link.md`).
 */
interface MemoryRouter {
  location: NavigationLocation;
  move: (to: string) => void;
}

const MemoryContext = React.createContext<MemoryRouter | null>(null);

function useMemoryRouter(): MemoryRouter {
  const router = React.useContext(MemoryContext);
  if (router === null) throw new Error('the story renders inside MemoryRoutes');
  return router;
}

/** A module constant, as `NavigationBinding` asks: its hooks read the router from context. */
const MEMORY_BINDING: NavigationBinding = {
  useNavigate: () => {
    const { move } = useMemoryRouter();
    return (to: string | number) => {
      if (typeof to === 'string') move(to);
    };
  },
  useLocation: () => useMemoryRouter().location,
  useParams: () => ({}),
};

function locationOf(to: string): NavigationLocation {
  const at = to.indexOf('?');
  return at < 0 ? { pathname: to, search: '', hash: '' } : { pathname: to.slice(0, at), search: to.slice(at), hash: '' };
}

const MemoryRoutes = ({ initial, children }: { initial: string; children: React.ReactNode }) => {
  const [location, setLocation] = React.useState(() => locationOf(initial));
  const router = React.useMemo(() => ({ location, move: (to: string) => setLocation(locationOf(to)) }), [location]);
  return (
    <MemoryContext.Provider value={router}>
      <NavigationProvider binding={MEMORY_BINDING}>{children}</NavigationProvider>
    </MemoryContext.Provider>
  );
};

const KINDS = ['kds', 'tv', 'balanca'] as const;

const Filters = () => {
  const [params, setParams] = useSearchParams();
  const kind = params.get('tipo');
  const { location } = useMemoryRouter();
  const pick = (name: string) =>
    setParams(
      (current) => {
        current.set('tipo', name);
        return current;
      },
      { replace: true },
    );
  return (
    <Box gap={2} dataTestId="search-params">
      <Box direction="row" gap={1} wrap>
        {KINDS.map((name) => (
          <Button
            key={name}
            size="sm"
            variant={kind === name ? 'solid' : 'outline'}
            onClick={() => pick(name)}
            dataTestId={`filter-${name}`}
          >
            {name}
          </Button>
        ))}
        <Button size="sm" variant="text" onClick={() => setParams('')} dataTestId="filter-clear">
          Limpar
        </Button>
      </Box>
      <Text tabularNums dataTestId="search-params-address">{`${location.pathname}${location.search}`}</Text>
    </Box>
  );
};

const Demo = ({ initial }: { initial: string }) => (
  <MemoryRoutes initial={initial}>
    <Filters />
  </MemoryRoutes>
);

const meta: Meta<typeof Demo> = {
  title: 'Navigation/Link/useSearchParams',
  component: Demo,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:useSearchParams'],
  args: { initial: '/aparelhos?tipo=tv' },
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Starts on `?tipo=tv`; each filter replaces `tipo`, `Limpar` clears the query. */
export const Filter: Story = {};

/** No query yet: nothing selected. */
export const Empty: Story = { args: { initial: '/aparelhos' } };
