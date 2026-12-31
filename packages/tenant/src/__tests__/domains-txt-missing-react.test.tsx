// @vitest-environment jsdom
/**
 * A live domain whose TXT record left the provider (FUT-9526): amber with the
 * seven days counted while it is still up, red once it was taken down, and
 * Verificar answering in the row with what the verify saw. A name pointing
 * elsewhere is told once. A host that sends neither field, or a pack without
 * the new words, keeps today's row.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  TENANT_DOMAINS_TXT_COPY_KEYS,
  createDomainsScreen,
  validateDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainVerifyAnswer,
  type TenantDomainWrite,
  type TenantDomainsComponents,
  type TenantDomainsCopy,
} from '../domains/react';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Every word names its key: text `«key»`, a sentence `«key arg…»`. */
function group(shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(shape).map(([key, kind]) => [
      key,
      kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args.map(String)].join(' ')}»`,
    ]),
  );
}

function packOf(withTxt: boolean): TenantDomainsCopy {
  const active = group(TENANT_DOMAINS_COPY_SHAPE.active);
  if (!withTxt) for (const key of TENANT_DOMAINS_TXT_COPY_KEYS) delete active[key];
  return {
    records: group(TENANT_DOMAINS_COPY_SHAPE.records),
    pair: {
      ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
      pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
      answersAt: () => ({ before: '«answersAt»', after: '' }),
      redirectsFrom: () => ({ before: '', after: '' }),
      locale: 'en-GB',
    },
    active,
    closeAlert: '«close»',
  } as unknown as TenantDomainsCopy;
}

const PACK = packOf(true);
const components: TenantDomainsComponents = {
  ConfirmButton: ({ children, dataTestId }) => (
    <button type="button" data-testid={dataTestId}>
      {children}
    </button>
  ),
  Segmented: ({ dataTestId }) => <div data-testid={dataTestId} />,
};
const screenOf = createDomainsScreen({ copy: { locales: { 'x-test': PACK }, defaultLocale: 'x-test' }, components });

const NOW = Date.parse('2026-12-30T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
/** Missing since `ms` before NOW; it goes down seven days after that. */
const since = (ms: number) => iso(NOW - ms);

function item(extra: Partial<TenantDomainItem> = {}): TenantDomainItem {
  return {
    id: 'd1',
    hostname: 'example.net',
    wwwHostname: 'www.example.net',
    principal: 'root',
    principalHostname: 'example.net',
    status: 'ACTIVE',
    recordName: '_check.example.net',
    dnsRecords: {
      verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] },
      pointing: [{ type: 'A', name: '@', fqdn: 'example.net', values: ['203.0.113.10'] }],
    },
    dnsPointsHere: true,
    canonical: true,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: '2026-12-20T09:10:00.000Z',
    createdAt: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

const missing = (ms: number, extra: Partial<TenantDomainItem> = {}) => item({ txtMissingSince: since(ms), ...extra });
const DOWN_AT = since(2 * DAY);
const down = (extra: Partial<TenantDomainItem> = {}) =>
  item({ status: 'FAILED', txtMissingSince: since(9 * DAY), takenDownAt: DOWN_AT, ...extra });

interface Props {
  domain?: TenantDomainItem;
  copy?: TenantDomainsCopy;
  busy?: boolean;
  errors?: TenantDomainRefusal<TenantDomainItem>[];
  run?: (write: TenantDomainWrite<TenantDomainItem>) => void;
}

function Card({ domain = item(), copy = PACK, busy = false, errors = [], run = vi.fn() }: Props) {
  return (
    <screenOf.DomainsCard
      domains={[domain]}
      removed={[]}
      dnsTargets={['203.0.113.10']}
      disabled={false}
      copy={copy}
      platformAddress="app.example.org/acme"
      writes={{ writes: { errors, isPending: () => busy, dismiss: vi.fn() }, run, remove: vi.fn(async () => undefined) }}
    />
  );
}

/** The words a body sets apart: its inner spans, in order. */
const boldIn = (body: HTMLElement) => [...body.querySelectorAll('span')].map((span) => span.textContent);
/** A synchronous DOM focus, inside act: nothing to await. */
function focusOn(element: HTMLElement) {
  act(() => {
    HTMLElement.prototype.focus.call(element);
  });
}
const check = (id: string) => screen.getByTestId(`domain-check-${id}`);
const chip = () => screen.getByTestId('domain-status');

function atNow() {
  vi.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
}

describe('Falta o TXT: the record gone, the domain still up', () => {
  it('the first day: amber check, the date it goes down, seven days left, the count just started', () => {
    atNow();
    render(<Card domain={missing(HOUR)} />);
    const txt = check('txt');
    expect(txt.dataset.state).toBe('warn');
    expect(txt.textContent).toContain('«txtMissingTitle»');
    const body = within(txt).getByTestId('domain-txt-missing-body').textContent ?? '';
    expect(body.startsWith(`«txtMissingBody «txtMissingDate ${iso(NOW - HOUR + 7 * DAY)}» 7 `)).toBe(true);
    expect(body.endsWith(' example.net,www.example.net»')).toBe(true);
    expect(within(txt).getByTestId('domain-txt-days').textContent).toBe('«txtMissingStarted»');
    expect(txt.textContent).not.toContain('«txtFound»');
  });

  it('sets the date and each name in bold, as the prototype does; www never split on the bare name', () => {
    atNow();
    render(<Card domain={missing(DAY)} />);
    const bold = boldIn(screen.getByTestId('domain-txt-missing-body'));
    expect(bold).toEqual([`«txtMissingDate ${iso(NOW - DAY + 7 * DAY)}»`, 'example.net', 'www.example.net']);
  });

  it('the third day: two of seven days, five left', () => {
    atNow();
    render(<Card domain={missing(2 * DAY + HOUR)} />);
    expect(screen.getByTestId('domain-txt-days').textContent).toBe('«txtMissingDays 2»');
    expect(screen.getByTestId('domain-txt-missing-body').textContent).toContain(' 5 ');
  });

  it('says how to fix it, above the record to publish again, always shown with its copy button', () => {
    atNow();
    render(<Card domain={missing(DAY)} />);
    const txt = check('txt');
    expect(within(txt).getByTestId('domain-txt-how').textContent).toBe('«txtMissingHow»');
    const record = within(txt).getByTestId('domain-txt-record');
    expect(within(record).getAllByRole('textbox').map((field) => (field as HTMLInputElement).value)).toContain('tok-123');
    expect(within(record).getAllByTestId('domain-record-copy').length).toBeGreaterThan(0);
    expect(screen.queryAllByTestId('domain-txt-toggle')).toHaveLength(0);
  });

  it('the bar is drawn only, seven segments, as many filled as days; the words carry it', () => {
    atNow();
    render(<Card domain={missing(3 * DAY)} />);
    const bar = screen.getByTestId('domain-txt-days-bar');
    expect(bar.getAttribute('aria-hidden')).toBe('true');
    expect(within(bar).getAllByTestId(/^domain-txt-days-bar-segment-/)).toHaveLength(7);
    expect(screen.getByTestId('domain-txt-days').dataset.days).toBe('3');
  });

  it('the status chip says when it goes down, amber, never "active"', () => {
    atNow();
    render(<Card domain={missing(HOUR)} />);
    expect(chip().textContent).toBe(`«txtMissingChip ${iso(NOW - HOUR + 7 * DAY)}»`);
    expect(chip().className).toMatch(/Warning/);
  });

  it('keeps the other two checks, the principal and where it answers', () => {
    atNow();
    render(<Card domain={missing(DAY)} />);
    expect(check('pointing').dataset.state).toBe('ok');
    expect(check('platform').dataset.state).toBe('ok');
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
    expect(screen.getByTestId('domain-answers')).toBeTruthy();
  });
});

describe('the count of days, on a fixed clock', () => {
  it.each([
    [0, 0],
    [23 * HOUR, 0],
    [24 * HOUR, 1],
    [6 * DAY + 23 * HOUR, 6],
  ])('missing for %i ms counts %i days', (elapsed, days) => {
    atNow();
    render(<Card domain={missing(elapsed)} />);
    expect(screen.getByTestId('domain-txt-days').dataset.days).toBe(String(days));
    expect(screen.queryAllByTestId('domain-txt-due')).toHaveLength(0);
  });

  it('past the date and still up: seven of seven, and it goes down at the next check', () => {
    atNow();
    render(<Card domain={missing(8 * DAY)} />);
    expect(screen.getByTestId('domain-txt-days').textContent).toBe('«txtMissingDays 7»');
    expect(screen.getByTestId('domain-txt-due').textContent).toBe('«txtMissingDue»');
    expect(screen.getByTestId('domain-txt-missing-body').textContent).toContain(' 0 ');
  });

  it('moves on by itself when a day turns, with no re-render of the row', () => {
    atNow();
    render(<Card domain={missing(23 * HOUR)} />);
    expect(screen.getByTestId('domain-txt-days').textContent).toBe('«txtMissingStarted»');
    act(() => {
      vi.advanceTimersByTime(HOUR);
    });
    expect(screen.getByTestId('domain-txt-days').textContent).toBe('«txtMissingDays 1»');
  });

  it('keeps no timer once the seven days are over: nothing left to count', () => {
    atNow();
    render(<Card domain={missing(8 * DAY)} />);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a new start on the same row is counted from the time now, not the old frozen clock', () => {
    atNow();
    const { rerender } = render(<Card domain={missing(8 * DAY)} />);
    act(() => {
      vi.advanceTimersByTime(3 * DAY);
    });
    rerender(<Card domain={item({ txtMissingSince: iso(NOW + 3 * DAY - 2 * DAY) })} />);
    expect(screen.getByTestId('domain-txt-days').dataset.days).toBe('2');
  });

  it('drops its timer when the row goes away', () => {
    atNow();
    const { unmount } = render(<Card domain={missing(2 * DAY)} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Fora do ar: taken down for the missing record', () => {
  it('a red check: when it went down, why, which names, and where the tenant still answers', () => {
    atNow();
    render(<Card domain={down()} />);
    const txt = check('txt');
    expect(txt.dataset.state).toBe('down');
    expect(txt.textContent).toContain(`«takenDownTitle ${DOWN_AT}»`);
    expect(within(txt).getByTestId('domain-txt-down-body').textContent).toBe(
      '«takenDownBody example.net,www.example.net app.example.org/acme»',
    );
    expect(boldIn(within(txt).getByTestId('domain-txt-down-body'))).toEqual(['example.net', 'www.example.net', 'app.example.org/acme']);
    expect(within(txt).getByTestId('domain-txt-days').textContent).toBe('«txtMissingDays 7»');
    expect(within(txt).getByTestId('domain-txt-how').textContent).toBe('«takenDownHow example.net,www.example.net»');
    expect(within(txt).getByTestId('domain-txt-record')).toBeTruthy();
  });

  it('the red chip says it is down', () => {
    atNow();
    render(<Card domain={down()} />);
    expect(chip().textContent).toBe('«takenDownChip»');
    expect(chip().className).toMatch(/Error/);
  });

  it('is drawn as the live row: its checks, Verificar beside Remover; no principal, no pending step', () => {
    atNow();
    render(<Card domain={down()} />);
    expect(screen.getByTestId('domain-checks')).toBeTruthy();
    expect(screen.getByTestId('domain-verify').textContent).toBe('«verifyAction»');
    expect(screen.getByTestId('domain-remove')).toBeTruthy();
    expect(screen.queryAllByTestId('domain-principal')).toHaveLength(0);
    expect(screen.queryAllByTestId('domain-answers')).toHaveLength(0);
    // The record is the check's; no numbered step of a pending claim below.
    expect(screen.getAllByTestId('domain-txt-record')).toHaveLength(1);
    expect(screen.getByTestId('domain-row').textContent).not.toContain('«txtStepPair»');
  });

  it('while its verify runs, the button says so', () => {
    atNow();
    render(<Card domain={down()} busy />);
    expect(screen.getByTestId('domain-verify').textContent).toContain('«verifying»');
  });

  it('a FAILED domain that was not taken down keeps its failure, its records and its principal', () => {
    atNow();
    render(<Card domain={item({ status: 'FAILED' })} />);
    expect(screen.queryAllByTestId('domain-checks')).toHaveLength(0);
    expect(chip().textContent).toBe('«verificationFailed»');
    expect(screen.getByTestId('domain-row').textContent).toContain('«txtStepPair»');
    expect(screen.getByTestId('domain-principal')).toBeTruthy();
  });
});

describe('a domain without a pair', () => {
  it('names its one address, missing and taken down', () => {
    atNow();
    const single = { wwwHostname: null, principalHostname: 'shop.example.net', hostname: 'shop.example.net' };
    render(<Card domain={missing(DAY, single)} />);
    expect(screen.getByTestId('domain-txt-missing-body').textContent).toContain(' shop.example.net»');
    cleanup();
    render(<Card domain={down(single)} />);
    expect(screen.getByTestId('domain-txt-down-body').textContent).toBe('«takenDownBody shop.example.net app.example.org/acme»');
    expect(screen.getByTestId('domain-txt-how').textContent).toBe('«takenDownHow shop.example.net»');
  });
});

describe('an ACTIVE domain pointing elsewhere: one warning, not three', () => {
  it('the pointing check holds the record to publish; no warning and no record block below', () => {
    render(<Card domain={item({ dnsPointsHere: false })} />);
    expect(check('pointing').dataset.state).toBe('warn');
    expect(within(check('pointing')).getAllByTestId('domain-dns-target')).toHaveLength(1);
    expect(screen.getAllByTestId('domain-dns-target')).toHaveLength(1);
    expect(screen.queryAllByTestId('domain-not-pointed')).toHaveLength(0);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('a subdomain pointing elsewhere: its one record inside the check', () => {
    render(<Card domain={item({ dnsPointsHere: false, wwwHostname: null })} />);
    expect(within(check('pointing')).getAllByTestId('domain-dns-target')).toHaveLength(1);
    expect(screen.queryAllByTestId('domain-not-pointed')).toHaveLength(0);
  });

  it('a pending domain keeps its numbered records', () => {
    render(<Card domain={item({ status: 'PENDING', dnsPointsHere: false })} />);
    expect(screen.queryAllByTestId('domain-checks')).toHaveLength(0);
    expect(screen.getAllByTestId('domain-dns-target')).toHaveLength(1);
  });
});

describe('a host that sends neither field, or a pack without the new words', () => {
  it('neither field: today\'s healthy row', () => {
    render(<Card domain={item()} />);
    expect(check('txt').dataset.state).toBe('ok');
    expect(check('txt').textContent).toContain('«txtFound»');
    expect(chip().textContent).toBe('«active»');
  });

  it('null fields: the row is back to healthy', () => {
    render(<Card domain={item({ txtMissingSince: null, takenDownAt: null })} />);
    expect(check('txt').dataset.state).toBe('ok');
    expect(chip().textContent).toBe('«active»');
  });

  it('a pack without the new words draws today\'s row, missing or taken down', () => {
    const old = packOf(false);
    render(<Card copy={old} domain={missing(DAY)} />);
    expect(check('txt').dataset.state).toBe('ok');
    expect(chip().textContent).toBe('«active»');
    cleanup();
    render(<Card copy={old} domain={down()} />);
    expect(screen.queryAllByTestId('domain-checks')).toHaveLength(0);
    expect(chip().textContent).toBe('«verificationFailed»');
  });

  // Written out, not read from the package's list: a key dropped from that list must fail here.
  it.each([
    'txtMissingTitle', 'txtMissingDate', 'txtMissingBody', 'txtMissingHow', 'txtMissingChip', 'txtMissingDays',
    'txtMissingStarted', 'txtMissingDue', 'takenDownChip', 'takenDownTitle', 'takenDownBody', 'takenDownHow',
    'verifyFirstMiss', 'verifyStillMissing', 'verifyStillDown', 'verifyUnknown',
  ])('a pack missing only %s draws today\'s row: the words come all together or not at all', (key) => {
    const pack = packOf(true);
    delete (pack.active as unknown as Record<string, unknown>)[key];
    render(<Card copy={pack} domain={missing(DAY)} />);
    expect(check('txt').dataset.state).toBe('ok');
    expect(chip().textContent).toBe('«active»');
  });

  it('a pack without the new words still boots; a word given wrong is refused, named', () => {
    const config = (active: Record<string, unknown>) => ({
      copy: { locales: { 'x-test': { ...packOf(false), active } }, defaultLocale: 'x-test' },
      components,
    });
    expect(() => validateDomainsScreen(config(packOf(false).active as unknown as Record<string, unknown>))).not.toThrow();
    expect(() =>
      validateDomainsScreen(config({ ...(packOf(false).active as unknown as Record<string, unknown>), txtMissingBody: 'text' })),
    ).toThrow(/active\.txtMissingBody/);
  });
});

/** A host that answers its verify with what it saw, through `settled`, after its re-read. */
function settlingHost(answer: TenantDomainVerifyAnswer | 'never') {
  const writes: TenantDomainWrite<TenantDomainItem>[] = [];
  const run = vi.fn((write: TenantDomainWrite<TenantDomainItem>) => writes.push(write));
  const settle = () =>
    act(() => {
      const write = writes.at(-1);
      if (answer !== 'never' && write?.kind === 'verify') write.settled?.(answer);
    });
  return { run, settle };
}

const answerShown = () => screen.queryByTestId('domain-verify-txt');

describe('Verificar answers in the row with what the verify saw', () => {
  it('absent on a row that was counting nothing: the count starts now, polite, the focus kept on Verificar', async () => {
    const host = settlingHost({ txt: 'absent' });
    render(<Card run={host.run} />);
    const button = screen.getByTestId('domain-verify');
    // The tap starts from a focused Verificar, as a keyboard user's does; the check below waits for focus.
    focusOn(button);
    fireEvent.click(button);
    host.settle();
    const answer = answerShown();
    expect(answer?.dataset.answer).toBe('firstMiss');
    expect(answer?.textContent).toContain('«verifyFirstMiss»');
    expect(answer?.getAttribute('role')).toBe('status');
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('absent while counting: still missing, the date unchanged', () => {
    atNow();
    const host = settlingHost({ txt: 'absent' });
    render(<Card run={host.run} domain={missing(2 * DAY)} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(answerShown()?.textContent).toContain(`«verifyStillMissing ${iso(NOW - 2 * DAY + 7 * DAY)}»`);
  });

  it('absent on a domain taken down: still down, and where the tenant still answers', () => {
    atNow();
    const host = settlingHost({ txt: 'absent' });
    render(<Card run={host.run} domain={down()} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(answerShown()?.dataset.answer).toBe('stillDown');
    expect(answerShown()?.textContent).toContain('«verifyStillDown app.example.org/acme»');
  });

  it('unknown: its own answer, try again', () => {
    const host = settlingHost({ txt: 'unknown' });
    render(<Card run={host.run} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(answerShown()?.textContent).toContain('«verifyUnknown»');
  });

  // Amber while the domain is still up, red once it is down, neutral when the provider could not be asked.
  it.each([
    ['absent', 'a fresh row', () => item(), 'firstMiss', 'MuiAlert-colorWarning'],
    ['absent', 'a counting row', () => missing(2 * DAY), 'stillMissing', 'MuiAlert-colorWarning'],
    ['absent', 'a row taken down', () => down(), 'stillDown', 'MuiAlert-colorError'],
    ['unknown', 'a fresh row', () => item(), 'unknown', 'MuiAlert-colorInfo'],
  ] as const)('%s on %s: the %s answer in its tone', (txt, _row, domain, kind, tone) => {
    atNow();
    const { run, settle } = settlingHost({ txt });
    render(<Card run={run} domain={domain()} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    settle();
    expect(answerShown()?.dataset.answer).toBe(kind);
    expect(answerShown()?.className).toContain(tone);
  });

  it('present on a domain taken down: found, the domain back up', () => {
    atNow();
    const host = settlingHost({ txt: 'present' });
    render(<Card run={host.run} domain={down()} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(screen.getByTestId('domain-verify-found').textContent).toContain('«verifyFound»');
    expect(answerShown()).toBeNull();
  });

  it('present on a healthy row, whatever the last-seen time: found', () => {
    const host = settlingHost({ txt: 'present' });
    render(<Card run={host.run} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(screen.getByTestId('domain-verify-found')).toBeTruthy();
  });

  it('the answer closes, and gives the focus back to Verificar', async () => {
    const host = settlingHost({ txt: 'absent' });
    render(<Card run={host.run} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    fireEvent.click(screen.getByTestId('domain-verify-txt-close'));
    expect(answerShown()).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify')));
  });

  it('is read against the row at the tap: a count the re-read started is still the first miss', () => {
    const host = settlingHost({ txt: 'absent' });
    const { rerender } = render(<Card run={host.run} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card run={host.run} domain={item({ txtMissingSince: iso(NOW) })} />);
    host.settle();
    expect(answerShown()?.dataset.answer).toBe('firstMiss');
  });

  it('a host that never settles keeps today\'s answers: nothing claimed while the last-seen time stands', () => {
    const host = settlingHost('never');
    render(<Card run={host.run} domain={missing(DAY)} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    host.settle();
    expect(answerShown()).toBeNull();
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
  });

  it.each(['plan', 'rate'] as const)('settled(null) after a %s refusal: only the refusal is told', (reason) => {
    const host = settlingHost(null);
    const refusal: TenantDomainRefusal<TenantDomainItem> = {
      key: 'd1',
      message: '«route says no»',
      input: { kind: 'verify', domain: item() },
      reason,
    };
    const { rerender } = render(<Card run={host.run} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card run={host.run} errors={[refusal]} domain={item({ verifiedAt: '2026-12-30T00:00:00.000Z' })} />);
    host.settle();
    expect(answerShown()).toBeNull();
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
    expect(screen.getByTestId('domains-error')).toBeTruthy();
  });

  it('nothing is told while the verify still runs', () => {
    const { run, settle } = settlingHost({ txt: 'absent' });
    render(<Card run={run} busy />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    settle();
    expect(answerShown()).toBeNull();
  });
});

/** Taps Verificar and runs the write through busy and back, as a host's verify does (FUT-9556's signal). */
function tapAndRun(rerender: ReturnType<typeof render>['rerender'], props: Props) {
  fireEvent.click(screen.getByTestId('domain-verify'));
  rerender(<Card {...props} busy />);
  rerender(<Card {...props} />);
}

const notFoundShown = () => screen.queryByTestId('domain-verify-notfound');

describe("the host's answer wins over the row's guess (with FUT-9556's not-found answer)", () => {
  it('absent on a fresh row: one answer, the host one, and one TXT warning, not two', () => {
    const { run, settle } = settlingHost({ txt: 'absent' });
    const props: Props = { run };
    const { rerender } = render(<Card {...props} />);
    tapAndRun(rerender, props);
    settle();
    expect(answerShown()?.dataset.answer).toBe('firstMiss');
    expect(notFoundShown()).toBeNull();
    const title = check('txt').textContent ?? '';
    expect(title).toContain('«txtNotFound»');
    expect(title).not.toContain('«txtMissingTitle»');
  });

  it('absent on a counting row: the count is the one TXT warning', () => {
    atNow();
    const { run, settle } = settlingHost({ txt: 'absent' });
    const props: Props = { run, domain: missing(2 * DAY) };
    const { rerender } = render(<Card {...props} />);
    tapAndRun(rerender, props);
    settle();
    expect(answerShown()?.dataset.answer).toBe('stillMissing');
    expect(notFoundShown()).toBeNull();
    const title = check('txt').textContent ?? '';
    expect(title).toContain('«txtMissingTitle»');
    expect(title).not.toContain('«txtNotFound»');
  });

  it('present with the time unchanged: found, though the row alone would guess not found', () => {
    const { run, settle } = settlingHost({ txt: 'present' });
    const props: Props = { run };
    const { rerender } = render(<Card {...props} />);
    tapAndRun(rerender, props);
    settle();
    expect(screen.queryByTestId('domain-verify-found')).not.toBeNull();
    expect(notFoundShown()).toBeNull();
    expect(check('txt').textContent).not.toContain('«txtNotFound»');
  });

  it('a host that never settles keeps the guess: the not-found answer, and no host answer', () => {
    const { run, settle } = settlingHost('never');
    const props: Props = { run };
    const { rerender } = render(<Card {...props} />);
    tapAndRun(rerender, props);
    settle();
    expect(notFoundShown()).not.toBeNull();
    expect(answerShown()).toBeNull();
    expect(check('txt').textContent).toContain('«txtNotFound»');
  });
});

/** Records each `scrollIntoView` call (jsdom has none): on which element, and with what. */
function watchScroll() {
  const calls: { target: Element; options: unknown }[] = [];
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    writable: true,
    value(this: Element, options?: unknown) {
      calls.push({ target: this, options });
    },
  });
  const stop = () => {
    delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  };
  return { calls, stop };
}

describe('the answer and Verificar stay in view when the re-read redraws the row (UI-1)', () => {
  it('a first miss told by the host keeps Verificar, under its answer, in view', () => {
    const scroll = watchScroll();
    try {
      const { run, settle } = settlingHost({ txt: 'absent' });
      render(<Card run={run} />);
      const button = screen.getByTestId('domain-verify');
      fireEvent.click(button);
      expect(scroll.calls).toEqual([]);
      settle();
      expect(answerShown()?.dataset.answer).toBe('firstMiss');
      // The button's own holder is what is brought into view (its box's `revealKey`).
      expect(scroll.calls).toEqual([{ target: button.parentElement, options: { block: 'nearest' } }]);
    } finally {
      scroll.stop();
    }
  });

  it('a host that tells nothing moves nothing', () => {
    const scroll = watchScroll();
    try {
      const { run, settle } = settlingHost(null);
      render(<Card run={run} />);
      fireEvent.click(screen.getByTestId('domain-verify'));
      settle();
      expect(scroll.calls).toEqual([]);
    } finally {
      scroll.stop();
    }
  });
});
