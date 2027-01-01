import { Box } from '@12-apps/ui/layout/Box';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { onboardingRouter } from '../hono';
import { createPageTutorialClient } from '../journey-client';
import { onboardingWebManifest } from '../manifest/web';
import { EN_US_ONBOARDING_MESSAGES } from '../server';

import { fakeOnboardingDb } from './fake-db';

const owner = { userId: 'user', clientId: 'shop' };
const original = ['first', 'second'];
const changed = ['extra', 'second', 'first', 'last'];

function bind(db = fakeOnboardingDb(), steps = original, version = 1, actor = owner) {
  const { router } = onboardingRouter({
    db: async () => db, messages: EN_US_ONBOARDING_MESSAGES, resolveActor: () => actor,
    unauthenticatedMessage: 'Sign in',
    pageTutorials: [{ id: 'board', version, steps }, { id: 'order', version: 1, steps: ['first'] }],
  });
  const fetchImpl = (async (url: string, init?: RequestInit) => router.request(url, init)) as typeof fetch;
  const config = { apiBase: 'http://test.local', featureKey: 'board', fetchImpl };
  const { PageTutorial } = onboardingWebManifest.surface.create(config);
  return { db, router, PageTutorial, client: createPageTutorialClient(config) };
}

const copy = {
  resume: 'Resume', reset: 'Reset', confirm: 'Reset this page?', cancel: 'Cancel', retry: 'Retry',
  hint: 'Find this in your account menu', gotIt: 'Got it', updateTitle: (s: string) => 'New ' + s,
  skip: 'Pause', previous: 'Back', next: 'Next', restart: 'Restart', complete: 'Done', finish: 'Finish',
  requiresAction: 'Act',
};

function host(binding: ReturnType<typeof bind>, version = 1, onError = vi.fn(), target = true) {
  const { PageTutorial } = binding;
  const steps = changed.map(id => ({ id, title: id, content: 'About ' + id, target: '[data-testid="anchor"]' }));
  function Example() {
    const [menu, open] = useState(false);
    return (
      <PageTutorial scope="actor" version={version} steps={steps} onMenuChange={open} copy={copy} onError={onError}>
        {controls => <Box dataTestId={target ? 'anchor' : 'missing'}>{menu && controls}</Box>}
      </PageTutorial>
    );
  }
  return render(<Example />);
}

async function click(text: string) {
  fireEvent.click(await screen.findByText(text));
}

describe('page tutorial persistence', () => {
  it('resets only the requested page, rejects stale writes and isolates users and tenants', async () => {
    const { client, db } = bind();
    const order = await client.apply(await client.read('order'), 'seen');
    const start = await client.read('board');
    const a = await client.apply(start, 'seen');
    await expect(client.apply(start, 'seen')).rejects.toThrow('409');
    await expect(client.apply(a, 'complete')).rejects.toThrow('400');
    const b = await client.apply(a, 'seen', 'second');
    const done = await client.apply(b, 'complete');
    const reset = await client.apply(done, 'reset');
    expect(reset).toMatchObject({ status: 'active', current: 'first', seen: [], updates: [] });
    await expect(client.apply(b, 'complete')).rejects.toThrow('409');
    expect(await client.read('order')).toEqual(order);
    for (const actor of [{ ...owner, userId: 'other' }, { ...owner, clientId: 'other' }]) {
      expect((await bind(db, original, 1, actor).client.read('board')).status).toBe('not_started');
    }
  });

  it('keeps completed progress and acknowledges each new ID once, even on a second device', async () => {
    const { client, db } = bind();
    const a = await client.apply(await client.read('board'), 'seen');
    const b = await client.apply(a, 'seen', 'second');
    const done = await client.apply(b, 'complete');
    const v2 = bind(db, changed, 2).client;
    const pending = await v2.read('board');
    expect(pending).toMatchObject({ status: 'completed', updates: ['extra', 'last'] });
    await expect(v2.apply(done, 'reset')).rejects.toThrow('409');
    const notified = await v2.apply(pending, 'notice', 'extra');
    expect(notified.updates).toEqual(['last']);
    await expect(v2.apply(notified, 'notice', 'extra')).rejects.toThrow();
    await v2.apply(notified, 'notice', 'last');
    expect(await bind(db, [...changed].reverse(), 3).client.read('board')).toMatchObject({
      status: 'completed', current: 'second', updates: [],
    });
    expect((await v2.apply(await v2.read('board'), 'reset')).steps).toEqual(changed);
  });

  it('rejects unknown pages, duplicates, injected identity and skipped steps', async () => {
    expect(() => bind(undefined, ['a', 'a'])).toThrow();
    expect(() => bind(undefined, [], 0)).toThrow();
    const { router, client } = bind(undefined, changed);
    await expect(client.read('missing')).rejects.toThrow('404');
    const init = { method: 'PATCH', body: JSON.stringify({ version: 1, revision: 0, step: 'extra', op: 'seen', userId: 'x' }) };
    expect((await router.request('/onboarding/pages/board', init)).status).toBe(400);
    expect((await router.request('/onboarding/journey%3Apage%3Aboard%3Acurrent', init)).status).toBe(404);
    const state = await client.apply(await client.read('board'), 'seen');
    await expect(client.apply(state, 'seen', 'last')).rejects.toThrow();
    await expect(client.apply(state, 'notice', 'first')).rejects.toThrow();
  });
});

describe('page tutorial through Wiring', () => {
  it('applies live action requirements in both directions without restarting', async () => {
    const { PageTutorial, db } = bind();
    const view = (required: boolean) => {
      const steps = [...original].map(id => ({
        id, title: id, content: 'About ' + id, target: '[data-testid="anchor"]', requiresAction: required,
      }));
      return (
        <PageTutorial scope="actor" version={1} steps={steps} onMenuChange={vi.fn()} copy={copy} onError={vi.fn()}>
          {() => <Box dataTestId="anchor" />}
        </PageTutorial>
      );
    };
    const page = render(view(true));
    const next = await screen.findByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    page.rerender(view(false));
    expect(next.disabled).toBe(false);
    page.rerender(view(true));
    expect(next.disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByText('About first')).toBeTruthy();
    page.rerender(view(false));
    await click('Next');
    await screen.findByText('About second');
    expect(db.rows()).toHaveLength(1);
  });

  it('reports an initial read rejection after unmount without opening the previous account', async () => {
    const { client } = bind();
    const error = new Error('offline');
    vi.spyOn(client, 'read').mockRejectedValue(error);
    const { PageTutorial } = onboardingWebManifest.surface.create({
      apiBase: 'http://test.local', featureKey: 'board', pageClient: client,
    });
    const onError = vi.fn();
    const menu = vi.fn();
    const page = render(
      <PageTutorial scope="actor" version={1} steps={[]} onMenuChange={menu} copy={copy} onError={onError}>
        {() => null}
      </PageTutorial>,
    );
    page.unmount();
    await waitFor(() => expect(onError).toHaveBeenCalledWith(error));
    expect(menu).not.toHaveBeenCalled();
  });

  it('leaves a missing target unseen and reports the problem with a retry action', async () => {
    const binding = bind();
    const onError = vi.fn();
    host(binding, 1, onError, false);
    await screen.findByText('Retry');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(binding.db.rows()).toHaveLength(0);
    await click('Retry');
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(2));
  });

  it('shows a single new step on an idle return without a click and never repeats it', async () => {
    const binding = bind();
    await binding.client.apply(await binding.client.read('board'), 'seen');
    const next = bind(binding.db, [...original, 'extra']);
    host(next);
    await screen.findByText('New extra');
    await click('Done');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await next.client.read('board')).toMatchObject({ current: 'first', status: 'active', updates: [] });
  });

  it('opens automatically, explains pause, resumes, shows additions and preserves the paused cursor', async () => {
    const binding = bind();
    const first = host(binding);
    await click('Next');
    await screen.findByText('About second');
    await click('Pause');
    await screen.findByText(copy.hint);
    const writes = vi.spyOn(binding.db.onboardingState, 'updateMany');
    await click('Resume');
    await screen.findByText('About second');
    expect(writes).toHaveBeenCalledTimes(1);
    await click('Pause');
    await click('Got it');
    first.unmount();
    const newer = bind(binding.db, changed, 2);
    const next = host(newer, 2);
    await screen.findByText('New extra');
    await click('Next');
    await screen.findByText('New last');
    await click('Finish');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await newer.client.read('board')).toMatchObject({ current: 'second', status: 'paused', updates: [] });
    next.unmount();
    expect((await bind(binding.db, changed, 2).client.read('board')).updates).toEqual([]);
  });

  it('keeps the last dismissed announcement across visits until resumed and finished', async () => {
    const { db, client } = bind();
    const start = await client.apply(await client.read('board'), 'seen');
    await client.apply(await client.apply(start, 'seen', 'second'), 'complete');
    const newer = bind(db, [...original, 'extra'], 2);
    const first = host(newer, 2);
    await screen.findByText('New extra');
    await click('Pause');
    await screen.findByText('Resume');
    first.unmount();
    const { PageTutorial } = newer;
    render(
      <PageTutorial scope="actor" version={2} steps={[...changed].map(id => ({
        id, title: id, content: 'About ' + id, target: '[data-testid="anchor"]',
      }))} onMenuChange={vi.fn()} copy={copy} onError={vi.fn()}>
        {controls => <Box dataTestId="anchor">{controls}</Box>}
      </PageTutorial>,
    );
    await click('Resume');
    await screen.findByText('New extra');
    await click('Done');
    await screen.findByText('Reset');
    await waitFor(async () => expect((await newer.client.read('board')).pausedNotice).toBeUndefined());
    await waitFor(() => expect(screen.queryByText('Resume')).toBeNull());
  });

  it('resumes a dismissed update after completion and resets to the latest list in one write', async () => {
    const { db, client } = bind();
    const start = await client.apply(await client.read('board'), 'seen');
    await client.apply(await client.apply(start, 'seen', 'second'), 'complete');
    const newer = bind(db, changed, 2);
    const first = host(newer, 2);
    await screen.findByText('New extra');
    await click('Pause');
    await screen.findByText(copy.hint);
    expect((await newer.client.read('board')).pausedNotice).toBe('extra');
    first.unmount();
    const next = host(newer, 2);
    await screen.findByText('New last');
    await click('Pause');
    await click('Resume');
    await screen.findByText('New last');
    await click('Pause');
    await click('Reset');
    const writes = vi.spyOn(db.onboardingState, 'updateMany');
    await click('Reset');
    await screen.findByText('About extra');
    await waitFor(() => expect(writes).toHaveBeenCalledTimes(1));
    expect(await newer.client.read('board')).toMatchObject({ steps: changed, seen: ['extra'], updates: [] });
    next.unmount();
  });

  it('offers confirmation, shows the full page on replay', async () => {
    const binding = bind(undefined, changed);
    host(binding);
    await screen.findByText('extra');
    await click('Next');
    await screen.findByText('About second');
    await click('Pause');
    await click('Reset');
    await screen.findByText(copy.confirm);
    await click('Cancel');
    await click('Reset');
    await screen.findByText(copy.confirm);
    await click('Reset');
    await screen.findByText('extra');
    expect((await binding.client.read('board')).current).toBe('extra');
  });
});
