/**
 * The closing screens on a device (FUT-7314): the close page and its states,
 * the banner and the gone screen drawn by `@12-apps/ui`'s native renderers.
 * A shortcut has no address to follow there: its press goes through the host's
 * `navigate`, under the host's own paths.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createClosingScreens } from '../lifecycle/react/index.native';
import { BLOCKERS, HOSPITAL_PACK as copy, NAME, closingConfig, hostState, query, view, type HostState } from './lifecycle-react-fixtures';

afterEach(cleanup);

const CLOSING = view({ status: 'WINDING_DOWN', requestedAt: '2026-11-26T12:00:00Z', purgeAt: '2026-12-26T12:00:00Z' });

function page(host: HostState) {
  const toast = vi.fn();
  const navigate = vi.fn();
  const { ClosePage } = createClosingScreens(closingConfig(host, toast, navigate));
  render(<ClosePage slug="north" copy={copy} />);
  return { toast, navigate };
}

function field(testId: string): Element {
  const node = screen.getByTestId(testId);
  const inner = node.matches('input, textarea') ? node : node.querySelector('input, textarea');
  if (inner === null) throw new Error(`no field under ${testId}`);
  return inner;
}

describe('the close page on a device', () => {
  it("goes to a blocker's screen through the host's navigate, from a link", () => {
    const { navigate } = page(hostState({ view: query(view({ blockers: BLOCKERS })) }));
    const go = screen.getByTestId('close-blocker-admissions-go');
    expect(go.getAttribute('role')).toBe('link');
    fireEvent.click(go);
    expect(navigate).toHaveBeenCalledWith('/console/north/wards/admissions');
    expect(screen.getByTestId('close-missing').textContent).toBe('«h.missing(2)»');
  });

  it('asks for the export, then says it is preparing', async () => {
    const host = hostState();
    page(host);
    expect(screen.queryAllByTestId('close-data-preparing')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('close-data-export'));
    expect((await screen.findByTestId('close-data-preparing')).textContent).toBe('«h.dataPreparing»');
    expect(host.exportRun).toHaveBeenCalledTimes(1);
  });

  it('closes with the trimmed reason and the typed name', async () => {
    const host = hostState();
    page(host);
    fireEvent.click(screen.getByTestId('close-ward-open'));
    await screen.findByTestId('close-ward-reason');
    fireEvent.change(field('close-ward-reason'), { target: { value: ' moved away ' } });
    fireEvent.change(field('close-ward-name'), { target: { value: NAME } });
    const buttons = screen.getAllByRole('button', { name: '«h.closeAction»' });
    fireEvent.click(buttons[buttons.length - 1] as HTMLElement);
    await waitFor(() => expect(host.closeRun).toHaveBeenCalledWith({ reason: 'moved away', typedName: NAME }));
  });

  it('closing: says the dates, reopens and says so', async () => {
    const { toast } = page(hostState({ view: query(CLOSING) }));
    expect(screen.getByTestId('close-closing').textContent).toContain('«h.closingBody(D[2026-11-26]|D[2026-12-26])»');
    fireEvent.click(screen.getByTestId('close-reopen'));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('«h.reopened»', { severity: 'success', testId: 'ward-reopened-toast' }));
  });

  it.each([
    ['closed', 'SHUT', 'close-closed'],
    ['neither open nor closing', 'ON_HOLD', 'close-not-closable'],
  ])('%s: draws its one notice and no close', async (_name, status, testId) => {
    page(hostState({ view: query(view({ status })) }));
    expect(await screen.findByTestId(testId)).toBeTruthy();
    expect(screen.queryAllByTestId('close-act')).toHaveLength(0);
  });
});

describe('the banner and the gone screen on a device', () => {
  it('says the read-only line and a refused reopen', async () => {
    const host = hostState({
      state: query({ status: 'WINDING_DOWN', requestedAt: CLOSING.requestedAt, purgeAt: CLOSING.purgeAt }),
      reopenRun: vi.fn(async () => {
        throw new Error('not now');
      }),
    });
    const { ClosingBanner } = createClosingScreens(closingConfig(host));
    render(<ClosingBanner slug="north" copy={copy} />);
    expect(screen.getByTestId('closing-banner-read-only').textContent).toBe('«h.bannerReadOnly»');
    // Nothing is handed down from the alert on a device, so the note says its own size: the small step, not the body's 16.
    expect(screen.getByText('«h.bannerReadOnly»').style.fontSize).toBe('14px');
    fireEvent.click(screen.getByTestId('closing-banner-reopen'));
    expect((await screen.findByTestId('closing-banner-error')).textContent).toBe('not now');
  });

  it('sends a member kept out to the one other tenant', () => {
    const navigate = vi.fn();
    const { TenantGoneScreen } = createClosingScreens(closingConfig(hostState(), vi.fn(), navigate));
    render(<TenantGoneScreen refusal="closed" otherSlugs={['south']} onSignOut={vi.fn()} copy={copy} />);
    expect(screen.getByTestId('ward-gone-screen').textContent).toContain('«h.refusedClosedTitle»');
    fireEvent.click(screen.getByText('«h.switchTenant»'));
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
