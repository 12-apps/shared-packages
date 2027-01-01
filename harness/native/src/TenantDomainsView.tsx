import {
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainWrite,
  type TenantDomainsConfirmButton,
  type TenantDomainsSegmented,
} from '@12-apps/tenant/domains/react';
import { createWebTenantOverview, type TenantOverviewNotice, type TenantOverviewRead } from '@12-apps/tenant/network/overview';
import { ConfirmAction } from '@12-apps/ui/feedback/ConfirmAction';
import { Button } from '@12-apps/ui/form/Button';
import { ToggleGroup } from '@12-apps/ui/form/ToggleGroup';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { DOMAINS_COPY, OVERVIEW_COPY } from './tenant-domains-copy';

/**
 * The custom-domains card and the network overview of `@12-apps/tenant` as
 * Metro resolves them from the PUBLISHED tarball: `./domains/react` and
 * `./network/overview` through their `react-native` conditions. The android
 * export bundling them proves that no MUI, emotion or react-dom comes along.
 * A workspace app is the host: its words, its two widgets, and a server that
 * answers at once, or refuses under `&state=refused`. `down-rate` and
 * `down-plan` refuse the verify of a domain taken down; in `answer-ends` the
 * verify still misses the record, then the server's own check finds it.
 */
const CONFIRM_COPY = {
  cancel: 'Cancel',
  defaultError: 'It did not work. Try again.',
  irreversible: 'You cannot undo this.',
  typeToConfirm: (text: string) => `Type ${text}`,
};

const ConfirmButton: TenantDomainsConfirmButton = ({ onClick, confirm, children, ...button }) => (
  <ConfirmAction {...confirm} copy={CONFIRM_COPY} errorText={CONFIRM_COPY.defaultError} dataTestId="domain-remove-confirm" onConfirm={onClick}>
    {(request) => <Button {...button} wrapLabel onClick={request}>{children}</Button>}
  </ConfirmAction>
);

const Segmented: TenantDomainsSegmented = ({ label, value, options, disabled, busy, dataTestId, onPick }) => (
  <ToggleGroup
    variant="exclusive"
    look="segmented"
    aria-label={label}
    value={value}
    options={[...options]}
    disabled={disabled}
    busy={busy}
    dataTestId={dataTestId}
    onChange={(_event, next) => {
      if (next === 'root' || next === 'www') onPick(next);
    }}
  />
);

const { DomainsCard, PairAnnouncement } = createDomainsScreen({
  copy: { locales: { 'en-US': DOMAINS_COPY }, defaultLocale: 'en-US' },
  components: { ConfirmButton, Segmented },
});

const TARGETS = ['203.0.113.10'];
const TOKEN = 'workspace-verification=5f0c2b7e9a4d4c1f8e6b3a2d7c9f1e0b';

/** A pair for a root domain, one address for a subdomain. */
function domain(id: string, hostname: string, extra: Partial<TenantDomainItem> = {}): TenantDomainItem {
  const root = hostname.split('.').length === 2;
  const www = root ? `www.${hostname}` : null;
  const points = (name: string, fqdn: string) => ({ type: 'A', name, fqdn, values: TARGETS });
  return {
    id,
    hostname,
    wwwHostname: www,
    principal: 'root',
    principalHostname: hostname,
    status: 'PENDING',
    recordName: `_workspace.${hostname}`,
    dnsRecords: {
      verification: { type: 'TXT', name: '_workspace', fqdn: `_workspace.${hostname}`, values: [TOKEN] },
      pointing: www === null ? [points(hostname.split('.')[0] ?? '', hostname)] : [points('@', hostname), points('www', www)],
    },
    dnsPointsHere: null,
    canonical: false,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: null,
    createdAt: '2026-12-01T12:00:00Z',
    ...extra,
  };
}

const LIVE = { status: 'ACTIVE', dnsPointsHere: true, canonical: true, verifiedAt: '2026-12-20T12:00:00Z' };
const GONE = { archived: true, archivedAt: '2026-12-10T12:00:00Z', archivedBy: { userId: 'u1', name: 'Ana' } };
const LONG = 'members-of-the-northern-workspace.a-rather-long-organisation-name.example.com';

/** What each `state` starts with: the live domains, then the removed ones. */
const STARTS: Record<string, readonly [TenantDomainItem[], TenantDomainItem[]]> = {
  all: [
    [domain('live', 'example.com', LIVE), domain('new', 'example.org'), domain('elsewhere', LONG, { ...LIVE, canonical: false, dnsPointsHere: false })],
    [domain('gone', 'example.net', GONE), domain('gone-long', LONG, GONE)],
  ],
  empty: [[], []],
};
STARTS.refused = STARTS.all!;
STARTS.plan = STARTS.all!;
STARTS.rate = STARTS.all!;
const DOWN = { status: 'FAILED', txtMissingSince: '2026-12-20T12:00:00Z', takenDownAt: '2026-12-27T12:00:00Z' };
STARTS['down-rate'] = [[domain('down', 'example.com', DOWN)], []];
STARTS['down-plan'] = STARTS['down-rate'];
STARTS['answer-ends'] = [[domain('missing', 'example.com', { ...LIVE, txtMissingSince: new Date(Date.now() - 2 * 86_400_000).toISOString() })], []];

/** The reason each state refuses a write with; a state that is not here applies it. */
const REFUSES: Readonly<Record<string, 'plan' | 'rate' | undefined>> = {
  refused: undefined, plan: 'plan', rate: 'rate', 'down-plan': 'plan', 'down-rate': 'rate',
};

type Refusal = TenantDomainRefusal<TenantDomainItem>;
const REFUSED = 'The server is busy. Try again in a minute.';

/** The refusal the server answers a write with: a verify is told its reason, where the screen has words for it. */
const refusalOf = ({ kind, domain: asked }: TenantDomainWrite<TenantDomainItem>, state: string): Refusal => ({
  key: asked.id,
  message: REFUSED,
  input: { kind, domain: asked },
  reason: kind === 'verify' ? REFUSES[state] : undefined,
});

/** What an applied verify or principal write leaves in the domain. */
const applied = (write: TenantDomainWrite<TenantDomainItem>): Partial<TenantDomainItem> => {
  if (write.kind !== 'principal') return { ...LIVE, verifiedAt: '2026-12-30T12:00:00Z' };
  const { principal, domain: asked } = write;
  return { principal, principalHostname: principal === 'www' ? (asked.wwwHostname ?? asked.hostname) : asked.hostname };
};

/** The host's server: it applies a write at once, or answers it with a refusal. */
function useDomains(state: string, say: (text: string) => void) {
  const [[live, removed], setLists] = React.useState(STARTS[state] ?? STARTS.all!);
  const [errors, setErrors] = React.useState<readonly Refusal[]>([]);
  const refuses = state in REFUSES;
  const dismiss = (id: string): void => setErrors((now) => now.filter((each) => each.key !== id));
  const run = (write: TenantDomainWrite<TenantDomainItem>): void => {
    const { kind, domain: asked } = write;
    say(`${kind} ${asked.id}`);
    dismiss(asked.id);
    if (refuses) {
      setErrors((now) => [...now, refusalOf(write, state)]);
      if (kind === 'restore') write.settled?.(REFUSED);
    } else if (kind === 'restore') {
      setLists(([now, gone]) => [[...now, { ...asked, archived: false }], gone.filter((each) => each.id !== asked.id)]);
      write.settled?.(null);
    } else if (kind === 'verify' && state === 'answer-ends') {
      write.settled?.({ txt: 'absent' });
    } else {
      setLists(([now, gone]) => [now.map((each) => (each.id === asked.id ? { ...each, ...applied(write) } : each)), gone]);
    }
  };
  const remove = (asked: TenantDomainItem): Promise<void> => {
    if (refuses) return Promise.reject(new Error(REFUSED));
    setLists(([now, gone]) => [now.filter((each) => each.id !== asked.id), [{ ...asked, ...GONE }, ...gone]]);
    return Promise.resolve();
  };
  /** The server's own check finds every record: the rows move on with no verify of the person. */
  const found = (): void => setLists(([now, gone]) => [now.map((each) => ({ ...each, ...LIVE, txtMissingSince: null })), gone]);
  return { live, removed, found, writes: { writes: { errors, isPending: () => false, dismiss }, run, remove } };
}

function Domains({ state, say }: { state: string; say: (text: string) => void }): React.JSX.Element {
  const { live, removed, found, writes } = useDomains(state, say);
  return (
    <>
      <PairAnnouncement root="example.com" www="www.example.com" copy={DOMAINS_COPY.pair} />
      <DomainsCard
        domains={live}
        removed={removed}
        dnsTargets={TARGETS}
        disabled={false}
        copy={DOMAINS_COPY}
        platformAddress="workspaces.example.com/north"
        onShowPlans={() => say('plans')}
        writes={writes}
      />
      {state === 'answer-ends' && <Button variant="outline" onClick={found} testID="domains-server-found">The server finds the record</Button>}
    </>
  );
}

const place = (id: string, parentId: string | null, kind: 'network' | 'group' | 'unit', name: string) => ({
  id, parentId, kind, name, address: id, code: null, canManage: false,
});
const PLACES = [
  place('all', null, 'network', 'North organisation'),
  place('coast', 'all', 'group', 'Coast'),
  place('harbour', 'coast', 'unit', 'Harbour'),
  place('pier', 'harbour', 'unit', 'Pier, inside Harbour'),
  place('beach', 'coast', 'unit', 'Beach'),
  place('inland', 'all', 'group', 'Inland'),
  place('hill', 'inland', 'unit', 'Hill, a workspace with a name long enough for two lines'),
  place('spare', 'all', 'group', 'Spare'),
];
const notice = (id: string, placeId: string, kind: string, title: string): TenantOverviewNotice => ({
  id, placeId, kind, title, detail: 'Waiting since this morning',
});
const NOTICES = [
  notice('n1', 'harbour', 'late', 'Two requests are late'),
  notice('n2', 'pier', 'late', 'One request is late'),
  notice('n3', 'beach', 'closed', 'The workspace is closed'),
  notice('n4', 'hill', 'late', 'Three requests are late'),
];
const READY: TenantOverviewRead = {
  state: 'ready',
  places: PLACES,
  values: { harbour: { visits: 1200, open: 1 }, pier: { visits: 80, open: 1 }, beach: { visits: 340, open: 0 }, hill: { visits: 95, open: 1 } },
  notices: NOTICES,
};
/** Every place under a name of several lines, and a unit with a seven-digit figure. */
const LONG_NAMES: TenantOverviewRead = {
  ...READY,
  places: PLACES.map((each) => ({ ...each, name: `${each.name}: Northern workshop and members lounge, second floor` })),
  values: { ...READY.values, harbour: { visits: 1200000, open: 1 } },
};

/** A workspace and its group at the largest figure a cell holds whole: a currency of seven digits. */
const SEVEN_DIGITS: TenantOverviewRead = {
  ...READY,
  values: { ...READY.values, harbour: { visits: 9_999_999, open: 1 }, pier: { visits: 0, open: 1 }, beach: { visits: 0, open: 0 } },
};
/** One workspace at a currency of eight digits, wider than a figure's 123 px, beside short ones (FUT-9782). */
const EIGHT_DIGITS: TenantOverviewRead = {
  ...READY,
  values: { ...READY.values, harbour: { visits: 99_999_999, open: 1 } },
};
/** The cents a state writes its currency with; absent, a plain count. */
const CENTS: Readonly<Record<string, number>> = { reais: 0, cents: 2, wide: 2 };

const overviewOf = (cents: number | undefined) =>
  createWebTenantOverview({
    isEnabled: () => true,
    copy: OVERVIEW_COPY,
    figures: [
      {
        key: 'visits',
        label: 'Visits today',
        column: 'Visits',
        format: (total) => (cents === undefined ? String(total) : `R$ ${total.toLocaleString('pt-BR', { minimumFractionDigits: cents })}`),
      },
      { key: 'open', label: 'Open now', column: 'Open', format: (total, units) => `${String(total)} of ${String(units)}` },
    ],
    urgency: ['late', 'closed'],
  }).NetworkOverview;
const OVERVIEWS = { plain: overviewOf(undefined), reais: overviewOf(CENTS.reais), cents: overviewOf(CENTS.cents), wide: overviewOf(CENTS.wide) };

const readOf = (state: string): TenantOverviewRead => (state === 'long' ? LONG_NAMES : state === 'wide' ? EIGHT_DIGITS : state in CENTS ? SEVEN_DIGITS : READY);

/**
 * `state` is `empty` (a group with no workspace), `loading`, `failed`, `long` (long names, a long figure), `reais` or
 * `cents` (a currency of seven digits, without and with its cents), `wide` (one of eight digits beside short ones), or a network with everything in it.
 */
function Overview({ state, say }: { state: string; say: (text: string) => void }): React.JSX.Element {
  const [placeId, setPlaceId] = React.useState<string | null>(state === 'empty' ? 'spare' : null);
  const [failed, setFailed] = React.useState(state === 'failed');
  const read: TenantOverviewRead = state === 'loading' ? { state } : failed ? { state: 'failed', onRetry: () => setFailed(false) } : readOf(state);
  const NetworkOverview = state === 'reais' || state === 'cents' || state === 'wide' ? OVERVIEWS[state] : OVERVIEWS.plain;
  return (
    <NetworkOverview
      read={read}
      placeId={placeId ?? undefined}
      onOpenPlace={setPlaceId}
      onOpenUnit={(id) => say(`opened ${id}`)}
      onSeeNotice={(each) => say(`saw ${each.id}`)}
    />
  );
}

/** `screen` is `domains` or `network`; `state` starts it empty, or has the server refuse. */
export function TenantDomainsView({ screen, state }: { screen: string; state: string }): React.JSX.Element {
  const [note, setNote] = React.useState('nothing yet');
  const Shown = screen === 'network' ? Overview : Domains;
  return (
    <Stack gap={2}>
      <Shown state={state} say={setNote} />
      <Text size="sm" testID="domains-note">{note}</Text>
    </Stack>
  );
}
