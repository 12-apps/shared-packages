import type { Meta, StoryObj } from '@storybook/react-vite';
import * as React from 'react';

import { lazyComponent } from './lazyComponent';
import { Button } from '../../form/Button';
import { Box } from '../../layout/Box';
import { Text } from '../../typography/Text';

/** How long the story's loader waits, so the Suspense fallback is seen. */
const LOAD_MS = 900;

/** The component the loader resolves: what a host keeps in its own chunk. */
function LoadedPanel({ round }: { round: number }) {
  return (
    <Box bordered p={2} gap={1} dataTestId="loaded-panel">
      <Text weight="semibold">Loaded on first draw</Text>
      <Text color="secondary">{`Load ${round}: the loader resolved { default }.`}</Text>
    </Box>
  );
}

/** A loader shaped like a host's `async () => ({ default: (await import('./x')).X })`. */
const loadPanel = () =>
  new Promise<{ default: typeof LoadedPanel }>((resolve) => {
    setTimeout(() => resolve({ default: LoadedPanel }), LOAD_MS);
  });

/** The fallback Suspense draws while the chunk is on its way. */
const Fallback = () => (
  <Box bordered p={2} dataTestId="fallback">
    <Text color="secondary">Loading…</Text>
  </Box>
);

/**
 * `lazyComponent(loader)` behind `Suspense`: the fallback first, then the
 * loaded component. "Load again" mints a new lazy component, so its loader
 * runs again (a lazy component loads once, then draws at once).
 */
function Demo() {
  const [round, setRound] = React.useState(1);
  // A new lazy component per round, ONLY so the demo can replay the load: a host declares it once, at module scope.
  const Panel = React.useMemo(() => lazyComponent(loadPanel), [round]);
  return (
    <Box gap={2}>
      <React.Suspense fallback={<Fallback />}>
        <Panel round={round} />
      </React.Suspense>
      <Box direction="row">
        <Button variant="outline" size="sm" onClick={() => setRound((r) => r + 1)}>
          Load again
        </Button>
      </Box>
    </Box>
  );
}

/** Catches what a loader rejects with, as a screen's error boundary does. */
class Boundary extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  override state = { error: null as string | null };
  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <Box bordered p={2} gap={1} dataTestId="boundary">
        <Text weight="semibold">The error boundary caught it</Text>
        <Text color="secondary">{this.state.error}</Text>
      </Box>
    );
  }
}

/** A module that throws while loading: no reload can fix it, so it reaches the boundary at once. */
const BrokenPanel = lazyComponent(
  () =>
    new Promise<{ default: typeof LoadedPanel }>((_, reject) => {
      setTimeout(() => reject(new Error('The module threw while loading')), LOAD_MS);
    }),
);

function FailureDemo() {
  return (
    <Boundary>
      <React.Suspense fallback={<Fallback />}>
        <BrokenPanel round={1} />
      </React.Suspense>
    </Boundary>
  );
}

/**
 * A chunk a deploy removed: the browser's own message for a hashed file that is gone.
 * On the web the frame reloads ONCE (its address gains `_fresh`), the chunk is still
 * missing, and the second failure inside the guard window reaches the boundary.
 * On native nothing reloads: the failure reaches the boundary at once.
 */
const StalePanel = lazyComponent(
  () =>
    new Promise<{ default: typeof LoadedPanel }>((_, reject) => {
      setTimeout(() => reject(new Error('Failed to fetch dynamically imported module: /assets/panel-Ab12Cd.js')), LOAD_MS);
    }),
);

function StaleDemo() {
  return (
    <Boundary>
      <React.Suspense fallback={<Fallback />}>
        <StalePanel round={1} />
      </React.Suspense>
    </Boundary>
  );
}

const meta: Meta<typeof Demo> = {
  title: 'Utility/lazyComponent',
  component: Demo,
  parameters: { layout: 'padded' },
  tags: ['autodocs', 'component:lazyComponent'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The fallback while the loader runs, then the loaded component. */
export const LoadsOnFirstDraw: Story = {};

/** A loader that fails with an ordinary error: the nearest error boundary draws it, no reload. */
export const FailureReachesTheBoundary: Story = { render: () => <FailureDemo /> };

/**
 * A stale chunk: one reload onto the current build on the web, then the boundary.
 * Out of the test runner (`!test`) and the docs page (`!autodocs`): the reload replaces the frame it runs in.
 */
export const StaleChunkReloadsOnce: Story = { render: () => <StaleDemo />, tags: ['!test', '!autodocs'] };
