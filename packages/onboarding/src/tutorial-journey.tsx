import { hasTutorialTarget, TutorialOverlay, type TutorialOverlayProps, type TutorialStep } from '@12-apps/ui/feedback/TutorialOverlay';
import { Button } from '@12-apps/ui/form/Button';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { JourneyAction, JourneyProgress } from './journey';
import type { JourneyClient } from './journey-client';

export interface TutorialJourneyProps {
  client: JourneyClient;
  id: string;
  /** Change when switching actor or tenant without unmounting the shell. */
  scope: string;
  steps: readonly TutorialStep[];
  copy: TutorialOverlayProps['copy'] & { start: string; resume: string; retry: string };
  /** Resolve once the page and its target are ready. */
  prepare?: (step: JourneyProgress['steps'][number]) => Promise<void>;
  onError: (error: unknown) => void;
}

async function ready(
  result: JourneyProgress,
  { steps, prepare }: Pick<TutorialJourneyProps, 'steps' | 'prepare'>,
  mounted: { current: boolean },
) {
  const step = result.steps[result.current];
  if (!step) throw new Error('Missing journey step');
  await prepare?.(step);
  if (!mounted.current) return;
  const target = steps.find(item => item.id === step.id);
  if (!target || !hasTutorialTarget(target)) {
    throw new Error('Missing tutorial target for ' + step.id);
  }
}

function navigation(current: number, index: number): JourneyAction {
  if (index === 0) return 'restart';
  return index < current ? 'previous' : 'next';
}

export function TutorialJourney(props: TutorialJourneyProps) {
  return <JourneySession key={JSON.stringify([props.scope, props.id])} {...props} />;
}

function useSession(client: JourneyClient, id: string, onError: TutorialJourneyProps['onError']) {
  const [state, setState] = useState<JourneyProgress>();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const mounted = useRef(false);
  const errorHandler = useRef(onError);
  errorHandler.current = onError;

  useEffect(() => {
    let live = true;
    mounted.current = true;
    client.read(id).then(result => {
      if (live) setState(result);
    }).catch(error => {
      if (live) setFailed(true);
      errorHandler.current(error);
    });
    return () => { live = false; mounted.current = false; };
  }, [client, id, attempt]);

  const fail = useCallback((error: unknown) => {
    if (mounted.current) {
      setOpen(false);
      setFailed(true);
    }
    errorHandler.current(error);
  }, []);

  return { state, setState, open, setOpen, failed, mounted, fail, retry() {
    setFailed(false);
    setState(undefined);
    retry(n => n + 1);
  } };
}

function JourneySession({ client, id, steps, copy, prepare, onError }: TutorialJourneyProps) {
  const { state, setState, open, setOpen, failed, retry, mounted, fail } = useSession(client, id, onError);
  const busy = useRef(false);
  const acknowledgement = useRef<Promise<JourneyProgress> | null>(null);
  const lost = useCallback(() => fail(new Error('Tutorial target disappeared')), [fail]);

  function shown() {
    if (!state || acknowledgement.current) return;
    const step = state.steps[state.current];
    if (!step || state.visitedPages.includes(step.page)) return;
    const write = client.apply(state, 'seen');
    acknowledgement.current = write;
    void write.catch(fail);
  }

  async function apply(op: JourneyAction) {
    if (busy.current || !state) return;
    busy.current = true;
    try {
      // A quick Next waits for the visible page's acknowledgement. The
      // acknowledgement has its own error handler, so report a failure once.
      const prior = await (acknowledgement.current ?? Promise.resolve(state)).catch(() => null);
      if (!prior || !mounted.current) return;
      const result = await client.apply(prior, op);
      if (!mounted.current) return;
      acknowledgement.current = null;
      setOpen(false);
      setState(result);
      if (result.status === 'active') {
        await ready(result, { steps, prepare }, mounted);
        if (mounted.current) setOpen(true);
      }
    } catch (error) {
      fail(error);
    } finally {
      busy.current = false;
    }
  }

  if (failed) return <Button wrapLabel onClick={() => {
    acknowledgement.current = null;
    retry();
  }}>{copy.retry}</Button>;
  if (!state || state.status === 'completed') return null;
  const ordered = state.steps.map(ref => steps.find(step => step.id === ref.id))
    .filter((step): step is TutorialStep => Boolean(step));
  if (ordered.length !== state.steps.length) return null;
  const fresh = state.status === 'not_started';
  return (
    <>
      <Button wrapLabel onClick={() => { if (!open) void apply(fresh ? 'start' : 'resume'); }}>
        {fresh || open ? copy.start : copy.resume}
      </Button>
      {open && (
        <TutorialOverlay key={state.current} steps={ordered} copy={copy}
          initialStep={state.current} variant="spotlight" animated={false} allowSkip showProgress
          onShown={shown} onTargetLost={lost}
          onNavigate={index => void apply(navigation(state.current, index))}
          onSkip={() => void apply('pause')} onComplete={() => void apply('complete')} />
      )}
    </>
  );
}
