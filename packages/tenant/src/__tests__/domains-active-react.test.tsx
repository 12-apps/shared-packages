// @vitest-environment jsdom
/**
 * A live (ACTIVE) domain's row, FUT-6499: its three checks with their real
 * state, the TXT record on demand, Verificar beside Remover, and the answers of
 * a re-verify (busy, found, too many tries, not in the plan). A pack without
 * the `active` group keeps today's live row.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TENANT_DOMAINS_COPY_SHAPE,
  createDomainsScreen,
  validateDomainsScreen,
  type TenantDomainItem,
  type TenantDomainRefusal,
  type TenantDomainsComponents,
  type TenantDomainsCopy,
} from '../domains/react';
import { DomainsScreenProvider } from '../domains/react/context';
import { DomainRow, type RowRefusalState } from '../domains/react/row';

afterEach(cleanup);

/** Every word names its key: text `«key»`, a sentence `«key arg…»`. */
function group(shape: Record<string, 'text' | 'sentence'>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(shape).map(([key, kind]) => [
      key,
      kind === 'text' ? `«${key}»` : (...args: unknown[]) => `«${[key, ...args.map(String)].join(' ')}»`,
    ]),
  );
}

function packOf(withActive: boolean): TenantDomainsCopy {
  const pair = {
    ...group(TENANT_DOMAINS_COPY_SHAPE.pair),
    pairAnnouncement: () => ({ before: '', and: ' + ', after: '' }),
    answersAt: () => ({ before: '«answersAt»', after: '' }),
    redirectsFrom: () => ({ before: '', after: '' }),
    locale: 'en-GB',
  };
  return {
    records: group(TENANT_DOMAINS_COPY_SHAPE.records),
    pair,
    ...(withActive ? { active: group(TENANT_DOMAINS_COPY_SHAPE.active) } : {}),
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

function item(extra: Partial<TenantDomainItem> = {}): TenantDomainItem {
  return {
    id: 'd1',
    hostname: 'example.net',
    wwwHostname: 'www.example.net',
    principal: 'root',
    principalHostname: 'example.net',
    status: 'ACTIVE',
    recordName: '_check.example.net',
    dnsRecords: { verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] }, pointing: [] },
    dnsPointsHere: true,
    canonical: true,
    archived: false,
    archivedAt: null,
    archivedBy: null,
    verifiedAt: '2026-12-29T09:10:00.000Z',
    createdAt: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

interface Props {
  domain?: TenantDomainItem;
  copy?: TenantDomainsCopy;
  busy?: boolean;
  errors?: TenantDomainRefusal<TenantDomainItem>[];
  run?: () => void;
  dismiss?: () => void;
  onShowPlans?: () => void;
}

function Card({ domain = item(), copy = PACK, busy = false, errors = [], run = vi.fn(), dismiss = vi.fn(), onShowPlans }: Props) {
  return (
    <screenOf.DomainsCard
      domains={[domain]}
      removed={[]}
      dnsTargets={['203.0.113.10']}
      disabled={false}
      copy={copy}
      platformAddress="app.example.org/acme"
      onShowPlans={onShowPlans}
      writes={{ writes: { errors, isPending: () => busy, dismiss }, run, remove: vi.fn(async () => undefined) }}
    />
  );
}

const refusal = (reason?: 'plan' | 'rate'): TenantDomainRefusal<TenantDomainItem> => ({
  key: 'd1',
  message: '«route says no»',
  input: { kind: 'verify', domain: item() },
  reason,
});

const check = (id: string) => screen.getByTestId(`domain-check-${id}`);

describe('a live domain: the three checks', () => {
  it('a pair pointing here: the TXT seen and kept, both names pointing, the platform address, all passed', () => {
    render(<Card />);
    expect(check('txt').dataset.state).toBe('ok');
    expect(check('txt').textContent).toContain('«txtFound»');
    expect(check('txt').textContent).toContain('«txtSeen 2026-12-29T09:10:00.000Z» «txtKeep»');
    expect(check('pointing').dataset.state).toBe('ok');
    expect(check('pointing').textContent).toBe('✓«pointingPair»«pointingNames example.net,www.example.net»');
    expect(check('platform').dataset.state).toBe('ok');
    expect(check('platform').textContent).toContain('app.example.org/acme');
  });

  it('a subdomain says one address, never "both"', () => {
    render(<Card domain={item({ hostname: 'shop.example.net', wwwHostname: null })} />);
    expect(check('pointing').textContent).toContain('«pointingOne»');
    expect(check('pointing').textContent).not.toContain('«pointingPair»');
  });

  it('a pair is read name by name: only the www pointing elsewhere is a warning, named', () => {
    render(
      <Card
        domain={item({
          dnsPointsHere: false,
          dnsRecords: {
            verification: { type: 'TXT', name: '_check', fqdn: '_check.example.net', values: ['tok-123'] },
            pointing: [{ type: 'A', name: '@', fqdn: 'example.net', values: ['203.0.113.10'] }],
          },
          names: [
            { hostname: 'example.net', dnsPointsHere: true },
            { hostname: 'www.example.net', dnsPointsHere: false },
          ],
        })}
      />,
    );
    expect(check('pointing').dataset.state).toBe('warn');
    expect(check('pointing').textContent).toContain('«pointingNot www.example.net»');
    expect(check('pointing').textContent).not.toContain('«pointingPair»');
    // One warning, the check's (FUT-9526): the record to publish sits inside it, and no second warning below.
    expect(screen.queryAllByTestId('domain-not-pointed')).toHaveLength(0);
    expect(within(check('pointing')).getAllByTestId('domain-dns-target')).toHaveLength(1);
    expect(screen.getAllByTestId('domain-dns-target')).toHaveLength(1);
  });

  it('an unknown pointing is "not checked yet", never a problem', () => {
    render(<Card domain={item({ dnsPointsHere: null })} />);
    expect(check('pointing').dataset.state).toBe('unknown');
    expect(check('pointing').textContent).toContain('«pointingUnknown true»');
    expect(screen.queryAllByTestId('domain-not-pointed')).toHaveLength(0);
  });

  it('a record never seen by a verify still says to keep it', () => {
    render(<Card domain={item({ verifiedAt: null })} />);
    expect(check('txt').textContent).toContain('«txtKeep»');
    expect(check('txt').textContent).not.toContain('«txtSeen');
  });

  it('"Ver o registro TXT" shows the record, without the step number, and hides it again', () => {
    render(<Card />);
    const toggle = screen.getByTestId('domain-txt-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryAllByTestId('domain-txt-record')).toHaveLength(0);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('«hideTxt»');
    const shown = screen.getByTestId('domain-txt-record');
    expect(toggle.getAttribute('aria-controls')).toBe(shown.id);
    expect(within(shown).getAllByRole('textbox').map((field) => (field as HTMLInputElement).value)).toContain('tok-123');
    expect(shown.textContent).not.toContain('«txtStepPair»');
    fireEvent.click(toggle);
    expect(toggle.textContent).toBe('«showTxt»');
    expect(screen.queryAllByTestId('domain-txt-record')).toHaveLength(0);
  });
});

describe('a live domain: Verificar and its answers', () => {
  it('offers Verificar beside Remover, and it runs a verify of that domain', () => {
    const run = vi.fn();
    render(<Card run={run} />);
    expect(screen.getByTestId('domain-remove')).toBeTruthy();
    fireEvent.click(screen.getByTestId('domain-verify'));
    expect(run).toHaveBeenCalledWith({
      kind: 'verify',
      domain: expect.objectContaining({ id: 'd1' }),
      settled: expect.any(Function),
    });
  });

  it('while it runs the button says "Verificando…" and takes no second tap', () => {
    const run = vi.fn();
    render(<Card busy run={run} />);
    const button = screen.getByTestId('domain-verify');
    expect(button.textContent).toContain('«verifying»');
    expect(button.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(button);
    expect(run).not.toHaveBeenCalled();
  });

  it('a verify that saw the TXT again says so in the row; closing it clears it', async () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
    rerender(<Card domain={item({ verifiedAt: '2026-12-29T10:00:00.000Z' })} />);
    const found = screen.getByTestId('domain-verify-found');
    expect(found.textContent).toContain('«verifyFound»');
    fireEvent.click(within(found).getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0));
  });

  it('closing the found answer hands the focus back to Verificar, through a tap-sized close', async () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card domain={item({ verifiedAt: '2026-12-29T10:00:00.000Z' })} />);
    const close = screen.getByTestId('domain-verify-found-close');
    expect(close.tagName).toBe('BUTTON');
    fireEvent.click(close);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify')));
  });

  it('another write of the row, while the found answer shows, leaves the focus where it is', () => {
    const seen = item({ verifiedAt: '2026-12-29T10:00:00.000Z' });
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card domain={seen} />);
    expect(screen.getByTestId('domain-verify-found')).toBeTruthy();
    const focus = vi.spyOn(screen.getByTestId('domain-verify'), 'focus');
    rerender(<Card busy domain={seen} />);
    rerender(<Card domain={{ ...seen, principal: 'www' }} />);
    expect(focus).not.toHaveBeenCalled();
  });

  it('a verify that did not move the last-seen time claims nothing found', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card />);
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
  });

  it('a verify that did not find the TXT says so in the row, announced, and the TXT check turns a warning', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('ok');
    rerender(<Card />);
    const missed = screen.getByTestId('domain-verify-notfound');
    expect(missed.textContent).toContain('«verifyNotFound»');
    expect(missed.getAttribute('role')).toBe('status');
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('warn');
    expect(check('txt').textContent).toContain('«txtNotFound»');
    expect(check('txt').textContent).not.toContain('«txtFound»');
  });

  it('a tap that never went busy, or a refused verify, claims nothing missing', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    rerender(<Card busy />);
    rerender(<Card errors={[refusal()]} />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('ok');
  });

  it('a verify refused as too many tries, once its warning is closed, claims nothing missing', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card errors={[refusal('rate')]} />);
    fireEvent.click(screen.getByTestId('domains-error-close'));
    rerender(<Card />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('ok');
  });

  it('a verify refused as too many tries: closing its warning gives the focus back to Verificar', async () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card errors={[refusal('rate')]} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domains-error')));
    fireEvent.click(screen.getByTestId('domains-error-close'));
    rerender(<Card />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify')));
  });

  it('a verify that failed, once its error is closed, claims nothing missing', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card errors={[refusal()]} />);
    rerender(<Card />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('ok');
  });

  it('a refused verify claims nothing found either, when the last-seen time moves by another hand', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card errors={[refusal()]} />);
    rerender(<Card domain={item({ verifiedAt: '2026-12-29T10:00:00.000Z' })} />);
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(0);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
  });

  const principalRefusal = (domain: TenantDomainItem): TenantDomainRefusal<TenantDomainItem> => ({
    key: 'd1',
    message: '«principal says no»',
    input: { kind: 'principal', domain },
  });

  it('a found answer survives another write of the row being refused', () => {
    const seen = item({ verifiedAt: '2026-12-29T10:00:00.000Z' });
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card domain={seen} />);
    expect(screen.getByTestId('domain-verify-found')).toBeTruthy();
    rerender(<Card busy domain={seen} />);
    rerender(<Card domain={seen} errors={[principalRefusal(seen)]} />);
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(1);
    rerender(<Card domain={seen} />);
    expect(screen.queryAllByTestId('domain-verify-found')).toHaveLength(1);
    expect(check('txt').dataset.state).toBe('ok');
  });

  it('a not-found answer survives another write of the row being refused', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card />);
    expect(screen.getByTestId('domain-verify-notfound')).toBeTruthy();
    rerender(<Card busy />);
    rerender(<Card errors={[principalRefusal(item())]} />);
    expect(check('txt').dataset.state).toBe('warn');
    rerender(<Card />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(1);
    expect(check('txt').dataset.state).toBe('warn');
  });

  it('the not-found answer keeps the focus in the row, and its close hands it back to Verificar', async () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    // The answer moves no focus: it stays on the Verificar the person tapped, in the row.
    const moved = vi.spyOn(HTMLElement.prototype, 'focus');
    rerender(<Card />);
    expect(screen.getByTestId('domain-verify-notfound')).toBeTruthy();
    expect(moved).not.toHaveBeenCalled();
    moved.mockRestore();
    const close = screen.getByTestId('domain-verify-notfound-close');
    expect(close.tagName).toBe('BUTTON');
    expect(close.getAttribute('aria-label')).toBe('«close»');
    fireEvent.click(close);
    await waitFor(() => expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify')));
    // Closing the answer does not make the record found: the check stays a warning.
    expect(check('txt').dataset.state).toBe('warn');
  });

  it('a later verify that finds the TXT clears the warning and says found', () => {
    const { rerender } = render(<Card />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card />);
    expect(check('txt').dataset.state).toBe('warn');
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card busy />);
    rerender(<Card domain={item({ verifiedAt: '2026-12-29T10:00:00.000Z' })} />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(screen.getByTestId('domain-verify-found')).toBeTruthy();
    expect(check('txt').dataset.state).toBe('ok');
    expect(check('txt').textContent).toContain('«txtFound»');
  });

  it('too many tries: the warning in the row, Verificar held until it is closed', async () => {
    const dismiss = vi.fn();
    render(<Card errors={[refusal('rate')]} dismiss={dismiss} />);
    const told = screen.getByTestId('domains-error');
    expect(told.textContent).toContain('«verifyRate»');
    expect(told.textContent).not.toContain('«route says no»');
    expect((screen.getByTestId('domain-verify') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(told).getByRole('button', { name: '«close»' }));
    await waitFor(() => expect(dismiss).toHaveBeenCalledWith('d1'));
  });

  it('too many tries: the warning takes the focus, and gives it to Verificar once closed', async () => {
    const { rerender } = render(<Card />);
    rerender(<Card errors={[refusal('rate')]} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domains-error')));
    fireEvent.click(screen.getByTestId('domains-error-close'));
    rerender(<Card />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify')));
  });

  it('too many tries: the warning going away with no close leaves the focus where it is', () => {
    const { rerender } = render(<Card errors={[refusal('rate')]} />);
    const focus = vi.spyOn(screen.getByTestId('domain-verify'), 'focus');
    rerender(<Card busy />);
    rerender(<Card />);
    expect(focus).not.toHaveBeenCalled();
  });

  it('too many tries: the close is a tap-sized button of its own', () => {
    render(<Card errors={[refusal('rate')]} />);
    const close = screen.getByTestId('domains-error-close');
    expect(close.tagName).toBe('BUTTON');
    expect(close.getAttribute('aria-label')).toBe('«close»');
  });

  it('not in the plan: the locked chip in the button\'s place, opening the plans, and the line under it', () => {
    const onShowPlans = vi.fn();
    render(<Card errors={[refusal('plan')]} onShowPlans={onShowPlans} />);
    expect(screen.queryAllByTestId('domain-verify')).toHaveLength(0);
    const locked = screen.getByTestId('domain-verify-plan');
    expect(locked.textContent).toContain('«planLocked»');
    fireEvent.click(locked);
    expect(onShowPlans).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('domains-error').textContent).toBe('«planNote»');
    expect(screen.getByTestId('domain-remove')).toBeTruthy();
  });

  it('not in the plan: the line is announced, and the focus lands on the locked chip', async () => {
    const { rerender } = render(<Card />);
    rerender(<Card errors={[refusal('plan')]} onShowPlans={vi.fn()} />);
    expect(screen.getByTestId('domains-error').getAttribute('role')).toBe('status');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('domain-verify-plan')));
  });

  it('a refusal with no reason is told by its own message', () => {
    render(<Card errors={[refusal()]} />);
    expect(screen.getByTestId('domains-error').textContent).toContain('«route says no»');
    expect((screen.getByTestId('domain-verify') as HTMLButtonElement).disabled).toBe(false);
  });

  it('a pending row keeps its own verify: no checks, and a plan refusal told by its message', () => {
    render(<Card domain={item({ status: 'PENDING', verifiedAt: null })} errors={[refusal('plan')]} />);
    expect(screen.queryAllByTestId('domain-checks')).toHaveLength(0);
    expect(screen.getByTestId('domain-verify').textContent).toBe('«verifyAction»');
    expect(screen.getByTestId('domains-error').textContent).toContain('«route says no»');
  });
});

describe('which refusal of the row ends the re-verify ask (FUT-9556)', () => {
  const shape = (extra: Pick<RowRefusalState, 'verify'>): RowRefusalState => ({
    kind: 'other',
    message: '«route says no»',
    testId: 'domains-error',
    onDismiss: vi.fn(),
    ...extra,
  });

  function Row({ busy, refusal }: { busy: boolean; refusal?: RowRefusalState | null }) {
    return (
      <DomainsScreenProvider value={{ copy: PACK, components }}>
        <DomainRow
          domain={item()}
          dnsTargets={['203.0.113.10']}
          disabled={false}
          busy={busy}
          refusal={refusal}
          onVerify={vi.fn()}
          onPrincipal={vi.fn()}
          onRemove={vi.fn(async () => undefined)}
        />
      </DomainsScreenProvider>
    );
  }

  it.each([
    ['no refusal handed', undefined, false],
    ['a null refusal', null, false],
    ['a refusal of the verify itself', shape({ verify: true }), true],
    ['a refusal of another write', shape({ verify: false }), false],
    ['a refusal that says nothing of the verify', shape({}), false],
    ['a refusal with verify undefined', shape({ verify: undefined }), false],
  ])('%s', (_name, refusal, ends) => {
    const { rerender } = render(<Row busy={false} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Row busy />);
    rerender(<Row busy={false} refusal={refusal} />);
    rerender(<Row busy={false} />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(ends ? 0 : 1);
    expect(check('txt').dataset.state).toBe(ends ? 'ok' : 'warn');
  });
});

describe('a pack without the live row\'s words', () => {
  it('keeps today\'s live row: no checks and no Verificar', () => {
    render(<Card copy={packOf(false)} />);
    expect(screen.queryAllByTestId('domain-checks')).toHaveLength(0);
    expect(screen.queryAllByTestId('domain-verify')).toHaveLength(0);
  });

  it('a pack without the not-found words boots, and a not-found verify keeps today\'s row', () => {
    const older = packOf(true) as unknown as { active: Record<string, unknown> };
    delete older.active.verifyNotFound;
    delete older.active.txtNotFound;
    const copy = older as unknown as TenantDomainsCopy;
    expect(() =>
      validateDomainsScreen({ copy: { locales: { 'x-test': copy }, defaultLocale: 'x-test' }, components }),
    ).not.toThrow();
    const { rerender } = render(<Card copy={copy} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    rerender(<Card copy={copy} busy />);
    rerender(<Card copy={copy} />);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(check('txt').dataset.state).toBe('ok');
    expect(check('txt').textContent).toContain('«txtFound»');
  });

  it('boots without the group, and refuses a group missing a key, named', () => {
    const config = (copy: TenantDomainsCopy) => ({ copy: { locales: { 'x-test': copy }, defaultLocale: 'x-test' }, components });
    expect(() => validateDomainsScreen(config(packOf(false)))).not.toThrow();
    const partial = packOf(true) as unknown as { active: Record<string, unknown> };
    delete partial.active.verifyRate;
    expect(() => validateDomainsScreen(config(partial as unknown as TenantDomainsCopy))).toThrow(
      'domainsScreen.copy.locales.x-test.active.verifyRate',
    );
  });
});
