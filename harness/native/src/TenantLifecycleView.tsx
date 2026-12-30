import {
  createClosingScreens,
  createPlatformArchive,
  type TenantClosingBlocker,
  type TenantClosingView,
  type TenantLifecyclePin,
  type TenantMutation,
  type TenantQuery,
} from '@12-apps/tenant/lifecycle/react';
import { Sheet } from '@12-apps/ui/data-display/Sheet';
import { Input } from '@12-apps/ui/form/Input';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { WORKSPACE_COPY } from './tenant-lifecycle-copy';

/**
 * The lifecycle screens of `@12-apps/tenant` as Metro resolves them from the
 * PUBLISHED tarball: `./lifecycle/react` through its `react-native` condition.
 * The android export bundling them proves that no MUI, emotion or react-dom
 * comes along. A workspace app is the host: its words, its links, its overlay,
 * a server that closes and reopens, and one that refuses under `&state=refused`.
 */
const NAME = 'North workspace';
const CLOSING = { status: 'CLOSING', requestedAt: '2026-11-26T12:00:00Z', purgeAt: '2026-12-26T12:00:00Z' };
const OPEN = { status: 'OPEN', requestedAt: null, purgeAt: null };
const BLOCKERS: readonly TenantClosingBlocker[] = [
  { kind: 'orders', count: 2, path: 'orders' },
  { kind: 'invoices', count: 1, path: 'billing' },
];
const LIFECYCLE = { active: 'OPEN', closing: 'CLOSING', closed: 'CLOSED' } as const;

interface Host {
  view: TenantClosingView;
  show: (next: Partial<TenantClosingView>) => void;
  refuses: boolean;
}

const HostContext = React.createContext<Host | null>(null);

function useHost(): Host {
  const host = React.useContext(HostContext);
  if (host === null) throw new Error('no host');
  return host;
}

const read = <T,>(data: T): TenantQuery<T> => ({ data, isPending: false, isError: false, error: null, refetch: () => undefined });

/** A write the host answers at once: with its answer, or with the server's sentence. */
function useWrite<V, R>(answer: () => R): TenantMutation<V, R> {
  const { refuses } = useHost();
  const [state, setState] = React.useState<{ done: boolean; error: Error | null }>({ done: false, error: null });
  const send = (): Promise<R> => {
    const error = refuses ? new Error('The server is busy. Try again in a minute.') : null;
    setState({ done: error === null, error });
    return error === null ? Promise.resolve(answer()) : Promise.reject(error);
  };
  return {
    mutate: (_variables, options) => void send().then(options?.onSuccess, () => undefined),
    mutateAsync: send,
    isPending: false,
    isError: state.error !== null,
    isSuccess: state.done,
    error: state.error,
  };
}

const PIN: TenantLifecyclePin = { ready: true, busy: false, confirm: () => Promise.resolve(true) };
const statuses = { ...LIFECYCLE, closableFrom: ['OPEN'] };
const copy = { locales: { 'en-US': WORKSPACE_COPY }, defaultLocale: 'en-US' };
const PinFields = (): React.JSX.Element => <Input label="Your PIN" defaultValue="1234" dataTestId="lifecycle-pin" />;
const UndoNote = ({ text, dataTestId }: { text: string; dataTestId: string }): React.JSX.Element => (
  <Text size="sm" testID={dataTestId}>{text}</Text>
);

let went: (path: string) => void = () => undefined;
let said: (message: string) => void = () => undefined;

const closing = createClosingScreens({
  statuses,
  copy,
  refusals: { closing: 'TENANT_CLOSING', closed: 'TENANT_CLOSED', readOnly: 'TENANT_READ_ONLY' },
  paths: { app: '/w/', api: '/api/w/', closePage: 'settings/close' },
  errorAnswer: () => null,
  toast: (message) => said(message),
  navigate: (path) => went(path),
  currentPath: () => '/w/north/orders',
  testIdWord: 'workspace',
  hooks: {
    useClosingView: () => read(useHost().view),
    useClosingState: () => read(useHost().view),
    useRequestExport: () => useWrite<void, unknown>(() => null),
    useClose: () => {
      const { show } = useHost();
      return useWrite(() => show(CLOSING));
    },
    useReopen: () => {
      const { show } = useHost();
      return useWrite(() => {
        show(OPEN);
        return { status: 'OPEN' };
      });
    },
    useHoldsClose: () => true,
    usePathname: () => '/w/north/orders',
    usePin: () => PIN,
  },
  components: {
    PinFields,
    UndoNote,
    Link: ({ children }) => <>{children}</>,
    Frame: ({ children }) => <>{children}</>,
  },
  shortDay: (iso) => iso.slice(0, 10),
  nameLocale: 'en-US',
});

const platform = createPlatformArchive({
  statuses,
  copy,
  components: {
    PinFields,
    UndoNote,
    Overlay: ({ open, onClose, label, dataTestId, children }) => (
      <Sheet open={open} onOpenChange={onClose} size="full" aria-label={label} showCloseButton={false} dataTestId={dataTestId}>
        {children}
      </Sheet>
    ),
  },
  toast: (message) => said(message),
});

function Platform(): React.JSX.Element {
  const { view, show, refuses } = useHost();
  const [open, setOpen] = React.useState(false);
  const archived = view.status === LIFECYCLE.closing ? { day: '2026-11-26', actor: 'Ana', byPlatform: true, reason: 'Asked by phone' } : null;
  const archive = (): Promise<void> => {
    if (refuses) return Promise.reject(new Error('The server is busy. Try again in a minute.'));
    show(CLOSING);
    return Promise.resolve();
  };
  return (
    <>
      <platform.ArchiveCard
        status={view.status}
        archived={archived}
        blockers={read(view.blockers)}
        purgeDay="2026-12-26"
        canArchive
        canRestore
        onArchive={() => setOpen(true)}
        onRestore={() => show(OPEN)}
        copy={WORKSPACE_COPY}
      />
      <platform.ArchivePanel
        open={open}
        name={NAME}
        purgeDay="2026-12-26"
        purgeShortDay="12-26"
        blockers={read(view.blockers)}
        pin={PIN}
        copy={WORKSPACE_COPY}
        onConfirm={archive}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const SCREENS: Record<string, () => React.JSX.Element> = {
  page: () => (
    <>
      <closing.ClosingBanner slug="north" copy={WORKSPACE_COPY} />
      <closing.ClosePage slug="north" copy={WORKSPACE_COPY} />
    </>
  ),
  platform: () => <Platform />,
  gone: () => <closing.TenantGoneScreen refusal="closed" otherSlugs={['south']} onSignOut={() => said('signed out')} copy={WORKSPACE_COPY} />,
};

/** `screen` is `page`, `platform` or `gone`; `state` starts it `blocked`, `closing` or `closed`, or has the server refuse. */
export function TenantLifecycleView({ screen, state }: { screen: string; state: string | null }): React.JSX.Element {
  const [note, setNote] = React.useState('nothing yet');
  const [view, setView] = React.useState<TenantClosingView>({
    ...(state === 'closing' ? CLOSING : OPEN),
    ...(state === 'closed' ? { status: LIFECYCLE.closed } : {}),
    name: NAME,
    blockers: state === 'blocked' ? BLOCKERS : [],
  });
  went = (path) => setNote(`went to ${path}`);
  said = setNote;
  const host = { view, refuses: state === 'refused', show: (next: Partial<TenantClosingView>) => setView((now) => ({ ...now, ...next })) };
  const Shown = SCREENS[screen] ?? SCREENS.page!;
  return (
    <HostContext.Provider value={host}>
      <Stack gap={2}>
        <Shown />
        <Text size="sm" testID="lifecycle-note">{note}</Text>
      </Stack>
    </HostContext.Provider>
  );
}
