import { TutorialTarget } from '@12-apps/ui/feedback/TutorialOverlay';
import { Button } from '@12-apps/ui/form/Button';
import { UiProvider } from '@12-apps/ui/provider';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { JourneyProgress } from '../journey';
import { onboardingWebManifest } from '../manifest/web';

it('resumes the bound journey at a registered native target', async () => {
  const state: JourneyProgress = {
    id: 'intro', version: 1, current: 1, status: 'paused', visitedPages: ['home'],
    steps: [{ id: 'first', page: 'home' }, { id: 'second', page: 'detail' }],
  };
  const read = vi.fn(async () => state);
  const apply = vi.fn(async (previous: JourneyProgress, op: string): Promise<JourneyProgress> => ({
    ...previous, current: op === 'restart' ? 0 : 1, status: op === 'pause' ? 'paused' : 'active',
  }));
  const { JourneyButton } = onboardingWebManifest.surface.create({
    featureKey: state.id, apiBase: '/api', journeyClient: { read, apply },
  });
  const copy = {
    start: 'Start', resume: 'Resume', retry: 'Retry', skip: 'Pause', previous: 'Back',
    next: 'Next', restart: 'Restart', complete: 'Done', finish: 'Finish', requiresAction: 'Act',
  };
  const steps = state.steps.map(({ id }) => ({ id, target: id, title: id, content: 'Body ' + id }));
  render(
    <UiProvider>
      <TutorialTarget target="first"><Button>Home</Button></TutorialTarget>
      <TutorialTarget target="second"><Button>Details</Button></TutorialTarget>
      <JourneyButton onError={vi.fn()} scope="tenant-user" steps={steps} copy={copy} />
    </UiProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Resume' }));
  expect(await screen.findByText('Body second')).toBeTruthy();
  expect(read).toHaveBeenCalledWith('intro');
  fireEvent.click(await screen.findByText('Back'));
  expect(await screen.findByText('Body first')).toBeTruthy();
  fireEvent.click(await screen.findByText('Next'));
  expect(await screen.findByText('Body second')).toBeTruthy();
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ current: 0 }), 'next');
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ current: 1 }), 'restart');
});
