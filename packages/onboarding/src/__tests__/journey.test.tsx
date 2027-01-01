import { Box } from '@12-apps/ui/layout/Box';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { onboardingRouter } from '../hono';
import { createJourneyClient } from '../journey-client';
import { onboardingServerManifest } from '../manifest/server';
import { onboardingWebManifest } from '../manifest/web';
import { EN_US_ONBOARDING_MESSAGES } from '../server';
import { TutorialJourney } from '../tutorial-journey';

import { fakeOnboardingDb } from './fake-db';

const steps = [{ id: 'one', page: 'home' }, { id: 'two', page: 'detail' }];
const definition = { id: 'intro', version: 1, steps };
const actor = { userId: 'a', clientId: 'tenant' };

function mount(db = fakeOnboardingDb(), who = actor, version = 1) {
  const { router } = onboardingRouter({
    db: async () => db, messages: EN_US_ONBOARDING_MESSAGES,
    unauthenticatedMessage: 'Sign in', resolveActor: () => who,
    journeys: [{ ...definition, version }],
  });
  const fetchImpl = (async (url: string, init?: RequestInit) => router.request(url, init)) as typeof fetch;
  return { client: createJourneyClient({ apiBase: 'http://test.local', fetchImpl }), router, db, fetchImpl };
}

function latch() {
  const gate = { resolve: () => {} };
  const promise = new Promise<void>(done => { gate.resolve = done; });
  return { promise, resolve: gate.resolve };
}

function buttonProps() {
  return {
      scope: 'a', id: 'intro', onError: vi.fn(),
      steps: definition.steps.map(({ id }) => ({ id, title: id, content: 'Body ' + id, target: '[data-testid="anchor"]' })),
      copy: { start: 'Start', resume: 'Resume', retry: 'Retry', skip: 'Pause', previous: 'Back',
        next: 'Next', restart: 'Restart', complete: 'Done', finish: 'Finish', requiresAction: 'Act' },
    };
}

describe('tutorial journeys', () => {
  it('rejects a delayed pause after completion without losing the page history', async () => {
    const { client, db } = mount();
    const first = await client.apply(await client.read('intro'), 'start');
    const last = await client.apply(first, 'next');
    const update = db.onboardingState.updateMany;
    const entered = latch();
    const release = latch();
    vi.spyOn(db.onboardingState, 'updateMany').mockImplementationOnce(async args => {
      entered.resolve();
      await release.promise;
      return update(args);
    });
    const delayed = client.apply(last, 'pause');
    await entered.promise;
    await client.apply(last, 'seen');
    await client.apply(last, 'complete');
    release.resolve();
    await expect(delayed).rejects.toThrow('409');
    await expect(client.apply(last, 'seen')).rejects.toThrow('409');
    expect(await client.read('intro')).toMatchObject({ status: 'completed', visitedPages: ['detail'] });
    expect(db.rows()[0]?.completedAt).toBeInstanceOf(Date);
  });

  it('uses three delegate calls including the seen guard and rejects a forged page list', async () => {
    const { client, db } = mount();
    const initial = await client.read('intro');
    const read = vi.spyOn(db.onboardingState, 'findUnique');
    const create = vi.spyOn(db.onboardingState, 'createMany');
    const update = vi.spyOn(db.onboardingState, 'updateMany');
    const active = await client.apply(initial, 'start');
    const seen = await client.apply(active, 'seen');
    expect(read).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    await expect(client.apply({ ...seen, visitedPages: ['forged'] }, 'seen')).rejects.toThrow('409');
    expect((await client.read('intro')).visitedPages).toEqual(['home']);
  });

  it('adds routes only for a registered catalog and rejects ambiguous steps', () => {
    const config = { db: async () => fakeOnboardingDb(), messages: EN_US_ONBOARDING_MESSAGES };
    const create = onboardingServerManifest.http.create;
    expect(create(config).routes).toHaveLength(2);
    expect(create({ ...config, journeys: [definition] }).routes).toHaveLength(4);
    expect(() => create({ ...config, journeys: [{ ...definition, steps: [...steps, ...steps] }] })).toThrow();
  });

  it('resumes across devices, remembers pages and isolates actors, tenants and versions', async () => {
    const { client, db } = mount();
    const first = await client.apply(await client.read('intro'), 'start');
    await expect(client.apply(first, 'complete')).rejects.toThrow('400');
    await client.apply(first, 'seen');
    const second = await client.apply(first, 'next');
    expect(second.visitedPages).toEqual(['home']);
    await client.apply(second, 'seen');
    await expect(client.apply(first, 'pause')).rejects.toThrow('409');
    await client.apply(second, 'pause');
    const other = mount(db).client;
    const paused = await other.read('intro');
    expect(paused).toMatchObject({ current: 1, status: 'paused', visitedPages: ['home', 'detail'] });
    const resumed = await other.apply(paused, 'resume');
    expect(resumed.current).toBe(1);
    const back = await other.apply(resumed, 'previous');
    expect(back.current).toBe(0);
    await other.apply(await other.apply(back, 'next'), 'complete');
    expect((await client.read('intro')).status).toBe('completed');
    await expect(other.apply(resumed, 'resume')).rejects.toThrow('400');
    for (const session of [mount(db, { ...actor, userId: 'b' }), mount(db, { ...actor, clientId: 'two' }), mount(db, actor, 2)]) {
      expect((await session.client.read('intro')).status).toBe('not_started');
    }
  });

  it('rejects undeclared journeys, generic writes and injected identity', async () => {
    const { router, client, db } = mount();
    await expect(client.read('unknown')).rejects.toThrow('404');
    const init = { method: 'PATCH', body: JSON.stringify({ op: 'start', version: 1, step: 'one', userId: 'x' }) };
    expect((await router.request('/onboarding/journeys/intro', init)).status).toBe(400);
    expect((await router.request('/onboarding/journey%3Aintro%3A1', init)).status).toBe(404);
    expect(db.rows()).toHaveLength(0);
  });

  it('lets the host receive input only for an interactive step', async () => {
    const { client } = mount();
    const props = buttonProps();
    const interactive = props.steps.map(step => ({ ...step, requiresAction: true }));
    const view = (steps: typeof props.steps) => (
      <Box dataTestId="anchor"><TutorialJourney {...props} steps={steps} client={client} /></Box>
    );
    const page = render(view(interactive));
    fireEvent.click(await screen.findByText('Start'));
    const overlay = await screen.findByTestId('tutorial-overlay');
    await waitFor(() => expect(getComputedStyle(overlay).pointerEvents).toBe('none'));
    page.rerender(view(props.steps));
    await waitFor(() => expect(getComputedStyle(overlay).pointerEvents).toBe('auto'));
    await waitFor(() => expect(overlay.contains(document.activeElement)).toBe(true));
  });

  it('recovers when a visible target disappears during acknowledgement', async () => {
    const { client } = mount();
    const props = buttonProps();
    const release = latch();
    const apply = client.apply;
    vi.spyOn(client, 'apply').mockImplementation(async (state, op) => {
      if (op === 'seen') await release.promise;
      return apply(state, op);
    });
    const button = <TutorialJourney {...props} client={client} />;
    const page = render(<Box>{button}<Box dataTestId="anchor" /></Box>);
    fireEvent.click(await screen.findByText('Start'));
    await screen.findByText('Next');
    await waitFor(() => expect(client.apply).toHaveBeenCalledWith(expect.anything(), 'seen'));
    page.rerender(<Box>{button}</Box>);
    await screen.findByText('Retry');
    release.resolve();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(props.onError).toHaveBeenCalledTimes(1);
  });

  it('reports a rejected write even if the launcher unmounts', async () => {
    const { client } = mount();
    const props = buttonProps();
    const release = latch();
    vi.spyOn(client, 'apply').mockImplementation(async () => {
      await release.promise;
      throw new Error('offline');
    });
    const page = render(<TutorialJourney {...props} client={client} />);
    fireEvent.click(await screen.findByText('Start'));
    await waitFor(() => expect(client.apply).toHaveBeenCalledTimes(1));
    page.unmount();
    release.resolve();
    await waitFor(() => expect(props.onError).toHaveBeenCalledTimes(1));
  });

  it('resumes the acknowledged step after unmount and after explicit pause', async () => {
    const { fetchImpl, client } = mount();
    const { JourneyButton } = onboardingWebManifest.surface.create({
      apiBase: 'http://test.local', featureKey: 'intro', fetchImpl,
    });
    const props = buttonProps();
    const prepared: string[] = [];
    const prepare = async ({ page }: { page: string }) => { prepared.push(page); };
    const page = render(<Box><JourneyButton {...props} prepare={prepare} /></Box>);
    fireEvent.click(await screen.findByText('Start'));
    expect(await screen.findByText('Retry')).toBeTruthy();
    expect(props.onError).toHaveBeenCalledTimes(1);
    expect((await client.read('intro')).visitedPages).toEqual([]);
    page.rerender(<Box dataTestId="anchor"><JourneyButton {...props} prepare={prepare} /></Box>);
    fireEvent.click(await screen.findByText('Retry'));
    const trigger = await screen.findByText('Resume');
    fireEvent.click(trigger);
    await screen.findByText('Next');
    await waitFor(() => expect(screen.getByTestId('tutorial-overlay').contains(document.activeElement)).toBe(true));
    fireEvent.click(screen.getByText('Next'));
    expect(await screen.findByText('Body two')).toBeTruthy();
    expect(prepared).toEqual(['home', 'home', 'detail']);
    page.unmount();
    render(<Box dataTestId="anchor"><TutorialJourney {...props} client={client} /></Box>);
    fireEvent.click(await screen.findByText('Resume'));
    expect(await screen.findByText('Body two')).toBeTruthy();
    fireEvent.click(await screen.findByText('Pause'));
    fireEvent.click(await screen.findByText('Resume'));
    fireEvent.click(await screen.findByText('Finish'));
    await waitFor(() => expect(screen.queryByText('Body two')).toBeNull());
    expect((await client.read('intro')).status).toBe('completed');
  });
});
