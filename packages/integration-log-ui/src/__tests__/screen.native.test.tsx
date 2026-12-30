import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import packageJson from '../../package.json';
import type { IntegrationDiagnosticsClient } from '../client';
import * as entry from '../index';
import { integrationLogUiWebManifest } from '../manifest/web';
import { attempt, deferred, fakeClient, group, minutesAgo, now } from './fake-client';

/**
 * The whole screen through the native renderer: `../index` is `index.native.ts`
 * here, and `@12-apps/ui` answers with its React Native build. One case per
 * state an operator can be in.
 */

const PT = entry.PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES;

afterEach(cleanup);

function renderSurface(client: Partial<IntegrationDiagnosticsClient>, copyText?: (text: string) => Promise<void>): void {
  const { diagnostics: Diagnostics } = integrationLogUiWebManifest.surface.create({ client: fakeClient(client) });
  render(<Diagnostics messages={PT} now={now} layout="stacked" {...(copyText ? { copyText } : {})} />);
}

const FAILING: Partial<IntegrationDiagnosticsClient> = {
  failureSummary: () => Promise.resolve([group()]),
  list: () => Promise.resolve({ items: [attempt()], nextCursor: null }),
};

/**
 * Opens the first failure group and waits for its newest attempt. The draw that
 * shows the attempt also enables the copy button, and react-native-web hands a
 * Pressable its new press handler in an effect after that draw: a click in
 * between is refused, so the pending effects run first.
 */
async function openDetail(): Promise<void> {
  fireEvent.click(await screen.findByTestId('integration-failure-group'));
  await screen.findByTestId('integration-attempt');
  await act(async () => {});
}

/** Opens a select and picks one of its options by its words. */
async function pick(label: string, option: string): Promise<void> {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const row = await screen.findByRole('option', { name: option });
  await act(async () => {
    fireEvent.click(row);
  });
}

/** Opens a select, checks its list is drawn in a modal over the page that holds `row`, and closes it. */
async function expectOpensOver(label: string, row: HTMLElement): Promise<void> {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const modal = (await screen.findByRole('listbox')).closest<HTMLElement>('[role="dialog"]');
  if (!modal) throw new Error(`the list of "${label}" is drawn in the page, not in a modal`);
  expect(modal.contains(row)).toBe(false);
  const layers: number[] = [];
  for (let box: HTMLElement | null = modal; box && !box.contains(row); box = box.parentElement) {
    layers.push(Number(getComputedStyle(box).zIndex));
  }
  expect(layers.some((layer) => layer > 0)).toBe(true);

  fireEvent.keyUp(document, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
}

describe('the native entry', () => {
  it('is what the react-native condition resolves to, for the screen and for its manifest', () => {
    expect(packageJson.exports['.']['react-native']).toBe('./src/index.native.ts');
    expect(packageJson.exports['./manifest/web']['react-native']).toBe('./src/manifest/web.ts');
  });

  it('carries the names of the web entry', () => {
    expect(Object.keys(entry).sort()).toEqual([
      'EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES',
      'INTEGRATION_DIAGNOSTICS_MESSAGES',
      'IntegrationDiagnosticsScreen',
      'PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES',
      'WINDOW_HOURS',
      'createWebIntegrationDiagnostics',
      'supportText',
    ]);
  });
});

describe('the screen on a phone', () => {
  it('says it is loading until the summary answers', async () => {
    const summary = deferred<ReturnType<typeof group>[]>();
    renderSurface({ failureSummary: () => summary.promise });
    expect(screen.getByTestId('integration-failures-loading').textContent).toBe(PT.loading);

    await act(async () => summary.resolve([]));
    await waitFor(() => expect(screen.queryByTestId('integration-failures-loading')).toBeNull());
  });

  it('says there is no failure in the window', async () => {
    renderSurface({ failureSummary: () => Promise.resolve([]) });
    expect(await screen.findByTestId('integration-failures-empty')).not.toBeNull();
    expect(screen.queryAllByTestId('integration-failure-group')).toHaveLength(0);
  });

  it('announces a failed read and reads again on retry', async () => {
    const failureSummary = vi
      .fn<IntegrationDiagnosticsClient['failureSummary']>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([group()]);
    renderSurface({ ...FAILING, failureSummary });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(PT.loadFailed);
    fireEvent.click(screen.getByText(PT.retry));
    expect(await screen.findByTestId('integration-failure-group')).not.toBeNull();
  });

  it('lists the failures, opens one with its request and response, and goes back', async () => {
    renderSurface(FAILING);
    expect((await screen.findByTestId('integration-failure-group')).textContent).toContain('charge.create');

    await openDetail();
    const detail = screen.getByTestId('integration-attempt').textContent;
    expect(detail).toContain('https://api.provider.test/charges');
    expect(detail).toContain('UNAUTHORIZED');

    fireEvent.click(screen.getByText(PT.back));
    await waitFor(() => expect(screen.queryByTestId('integration-attempt')).toBeNull());
    expect(screen.getByTestId('integration-failure-group')).not.toBeNull();
  });

  it('draws the timeline of a correlation id', async () => {
    const later = attempt({ id: 'att_2', integration: 'infinitepay', attempt: 2, startedAt: minutesAgo(2), outcome: 'ok', error: undefined });
    renderSurface({ ...FAILING, timeline: () => Promise.resolve({ correlation: { kind: 'order', value: '1841' }, attempts: [attempt(), later], truncated: false, nextCursor: null }) });
    await openDetail();

    await act(async () => {
      fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    });
    expect(await screen.findByText(/infinitepay/)).not.toBeNull();
  });

  it('copies through the host, and offers no copy when the host gives no clipboard', async () => {
    const copyText = vi.fn(() => Promise.resolve());
    renderSurface(FAILING, copyText);
    await openDetail();
    fireEvent.click(screen.getByTestId('integration-copy-support'));
    await waitFor(() => expect(copyText).toHaveBeenCalledTimes(1));
    cleanup();

    renderSurface(FAILING);
    await openDetail();
    expect(screen.queryAllByTestId('integration-copy-support')).toHaveLength(0);
  });

  it('reads the failures again for the store and the integration picked', async () => {
    const failureSummary = vi
      .fn<IntegrationDiagnosticsClient['failureSummary']>()
      .mockResolvedValue([group(), group({ integration: 'ifood', operation: 'orders.poll' })]);
    renderSurface({ failureSummary, listTenants: () => Promise.resolve([{ id: 't_1', name: 'Entrega Sul' }, { id: 't_2', name: 'Pizzaria' }]) });
    await screen.findByTestId('integration-filter-tenant');

    await pick(PT.tenantFilterLabel, 'Pizzaria');
    await waitFor(() => expect(failureSummary.mock.lastCall?.[1]).toEqual({ tenantId: 't_2' }));

    await waitFor(() => expect(screen.getAllByTestId('integration-failure-group')).toHaveLength(2));
    await pick(PT.integrationFilterLabel, 'ifood');
    await waitFor(() => expect(failureSummary.mock.lastCall?.[1]).toEqual({ tenantId: 't_2', integration: 'ifood' }));
  });

  it('follows the correlation id picked in the timeline', async () => {
    const timeline = vi
      .fn<IntegrationDiagnosticsClient['timeline']>()
      .mockResolvedValue({ correlation: { kind: 'order', value: '1841' }, attempts: [attempt()], truncated: false, nextCursor: null });
    renderSurface({ ...FAILING, timeline });
    await openDetail();
    await act(async () => {
      fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    });
    await screen.findByTestId('integration-timeline-row');

    await pick(PT.correlationLabel, 'payment pay_7Hq1');
    await waitFor(() => expect(timeline.mock.lastCall?.[0]).toEqual({ kind: 'payment', value: 'pay_7Hq1' }));
  });

  it('opens each filter over the failures drawn after it', async () => {
    renderSurface({ ...FAILING, listTenants: () => Promise.resolve([{ id: 't_1', name: 'Entrega Sul' }]) });
    await screen.findByTestId('integration-filter-tenant');
    const row = await screen.findByTestId('integration-failure-group');
    for (const label of [PT.tenantFilterLabel, PT.integrationFilterLabel]) {
      await expectOpensOver(label, row);
    }
  });

  it('opens the timeline picker over the rows drawn after it', async () => {
    const read = { correlation: { kind: 'order', value: '1841' }, attempts: [attempt()], truncated: false, nextCursor: null };
    renderSurface({ ...FAILING, timeline: () => Promise.resolve(read) });
    await openDetail();
    await act(async () => {
      fireEvent.click(screen.getByTestId('integration-tab-timeline'));
    });
    const row = await screen.findByTestId('integration-timeline-row');
    await expectOpensOver(PT.correlationLabel, row);
  });
});
