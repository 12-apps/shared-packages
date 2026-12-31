/**
 * The domains card on a device (FUT-9323): the same factory under the
 * `react-native` condition, drawn by `@12-apps/ui`'s native renderers. The
 * writes, the refusals told in their own row and the test ids are a
 * browser's; a value is copied by the device's clipboard.
 */
import { Box } from '@12-apps/ui/layout/Box';
import { UiProvider } from '@12-apps/ui/provider';
import { copyText } from '@12-apps/ui/utility/copyText';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  createDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainWrite,
  type TenantDomainsCopy,
} from '../domains/react';
import { titled } from '../domains/react/platform';
import { statusContrast } from './status-chip-contrast';
import { unhandledDuring } from './unhandled-during';

vi.mock('@12-apps/ui/utility/copyText', () => ({ copyText: vi.fn(async () => true) }));

afterEach(cleanup);

/** Every word names its key: text `«key»`, a sentence `«key arg…»`. */
const group = (shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(shape).map(([key, kind]) => [key, kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args.map(String)].join(' ')}»`]),
  );

const PACK = {
  records: group(TENANT_DOMAINS_COPY_SHAPE.records),
  pair: {
    ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
    pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
    answersAt: () => ({ before: '«answersAt»', after: '' }),
    redirectsFrom: () => ({ before: '', after: '' }),
    locale: 'en-GB',
  },
  active: group(TENANT_DOMAINS_COPY_SHAPE.active),
  closeAlert: '«close»',
} as unknown as TenantDomainsCopy;

const { DomainsCard } = createDomainsScreen({
  copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' },
  components: { ConfirmButton: () => null, Segmented: () => null },
});

const item = (id: string, extra: Partial<TenantDomainItem> = {}): TenantDomainItem => ({
  id,
  hostname: `${id}.example.net`,
  wwwHostname: null,
  principal: 'root',
  principalHostname: `${id}.example.net`,
  status: 'PENDING',
  recordName: `_check.${id}.example.net`,
  dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: `_check.${id}.example.net`, values: ['tok-123'] }, pointing: [] },
  dnsPointsHere: null,
  canonical: false,
  archived: false,
  archivedAt: null,
  archivedBy: null,
  verifiedAt: null,
  createdAt: '2026-01-01T00:00:00Z',
  ...extra,
});
const NEW = item('new');
const GONE = item('gone', { archived: true, archivedAt: '2026-12-10T12:00:00Z', archivedBy: { userId: 'u1', name: 'Ana' } });

interface Given {
  domains?: TenantDomainItem[];
  removed?: TenantDomainItem[];
  errors?: TenantDomainRefusal<TenantDomainItem>[];
}

function card(given: Given = {}) {
  const run = vi.fn<(write: TenantDomainWrite<TenantDomainItem>) => void>();
  const dismiss = vi.fn();
  const drawn = ({ domains = [NEW], removed = [GONE], errors = [] }: Given) => (
    <DomainsCard
      domains={domains}
      removed={removed}
      dnsTargets={['203.0.113.10']}
      disabled={false}
      copy={PACK}
      writes={{ writes: { errors, isPending: () => false, dismiss }, run, remove: async () => undefined }}
    />
  );
  const view = render(drawn(given));
  return { run, dismiss, show: (next: Given) => view.rerender(drawn(next)) };
}

describe('the domains card on a device', () => {
  it('shows the records to publish and verifies the domain', () => {
    const { run } = card();
    expect(screen.getByDisplayValue('tok-123')).toBeTruthy();
    expect(screen.getAllByDisplayValue('203.0.113.10')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('domain-verify'));
    expect(run).toHaveBeenCalledWith({ kind: 'verify', domain: NEW, settled: expect.any(Function) });
  });

  it('copies a value and says so', async () => {
    card();
    const [copy] = screen.getAllByTestId('domain-record-copy');
    fireEvent.click(copy!);
    await waitFor(() => expect(copy!.textContent).toBe('«copiedValue»'));
    expect(copyText).toHaveBeenLastCalledWith('tok-123');
  });

  it('puts the focus in the field when the value cannot be copied', async () => {
    vi.mocked(copyText).mockResolvedValueOnce(false);
    card();
    fireEvent.click(screen.getAllByTestId('domain-record-copy')[0]!);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByDisplayValue('tok-123')));
  });

  it('puts the focus in the field when the copy fails for another reason, and the error reaches the host', async () => {
    const failure = new Error('x');
    vi.mocked(copyText).mockRejectedValueOnce(failure);
    card();
    const reached = await unhandledDuring(async () => {
      fireEvent.click(screen.getAllByTestId('domain-record-copy')[0]!);
      await waitFor(() => expect(copyText).toHaveBeenLastCalledWith('tok-123'));
    });
    expect(reached).toEqual([failure]);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByDisplayValue('tok-123')));
  });

  it('restores a removed domain, then puts the focus on its row', async () => {
    const { run, show } = card();
    fireEvent.click(screen.getByTestId('domain-restore'));
    const [write] = run.mock.calls[0]!;
    if (write.kind !== 'restore') throw new Error('not a restore');
    write.settled?.(null);
    show({ domains: [NEW, { ...GONE, archived: false }], removed: [] });
    await waitFor(() => expect(document.activeElement).toBe(screen.getAllByTestId('domain-row')[1]));
  });

  it('tells a refusal in the row it belongs to, and closes it', async () => {
    const { dismiss } = card({
      errors: [
        { key: 'new', message: '«busy»', input: { kind: 'verify', domain: NEW } },
        { key: 'gone', message: '«taken»', input: { kind: 'restore', domain: GONE } },
      ],
    });
    expect(within(screen.getByTestId('domain-row')).getByTestId('domains-error').textContent).toContain('«busy»');
    expect(within(screen.getByTestId('domain-removed-row')).getByTestId('domain-restore-error').textContent).toContain('«taken»');
    fireEvent.click(within(screen.getByTestId('domains-error')).getByRole('button'));
    // The notice folds away first, then tells the host.
    await waitFor(() => expect(dismiss).toHaveBeenCalledWith('new'));
  });

  it('lets long words give way in a row, which a device does only when told', () => {
    card({
      domains: [item('live', { status: 'ACTIVE', dnsPointsHere: true, verifiedAt: '2026-12-01T00:00:00Z' })],
      errors: [{ key: 'live', message: '«plan»', input: { kind: 'verify', domain: item('live') }, reason: 'plan' } as never],
    });
    const chip = screen.getByTestId('domain-verify-plan');
    expect(chip.parentElement!.style.flexShrink).toBe('1');
    // One line, cut at its end, is `nowrap` on a device's text too.
    for (const words of [within(chip).getByText('«planLocked»'), within(screen.getByTestId('domain-txt-toggle')).getByText('«showTxt»')]) {
      expect(getComputedStyle(words).whiteSpace).not.toBe('nowrap');
    }
    expect(screen.getByText('gone.example.net').parentElement!.style.flexShrink).toBe('1');
  });

  it('gives a device no title: it has no pointer to show one', () => {
    expect(titled('words')).toEqual({});
  });
});

describe('the status pill on a device', () => {
  const LIVE = item('live', { status: 'ACTIVE', dnsPointsHere: true });
  const PILLS = [['waiting', NEW], ['active', LIVE]] as const;

  for (const mode of ['light', 'dark'] as const)
    for (const [word, domain] of PILLS)
      it(`reads at 4.5:1 while ${word}, in ${mode}`, () => {
        render(
          <UiProvider theme={{ mode }}>
            <Box bg="paper" dataTestId="paper">
              <DomainsCard
                domains={[domain]}
                removed={[]}
                dnsTargets={[]}
                disabled={false}
                copy={PACK}
                writes={{ writes: { errors: [], isPending: () => false, dismiss: vi.fn() }, run: vi.fn(), remove: async () => undefined }}
              />
            </Box>
          </UiProvider>,
        );
        expect(statusContrast('paper')).toBeGreaterThanOrEqual(4.5);
      });
});
