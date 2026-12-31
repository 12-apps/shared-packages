import { hasTutorialTarget, TutorialOverlay, type TutorialOverlayProps, type TutorialStep } from '@12-apps/ui/feedback/TutorialOverlay';
import { Button } from '@12-apps/ui/form/Button';
import { useEffect, useRef, useState } from 'react';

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
  onError?: (error: unknown) => void;
}

async function ready(
  result: JourneyProgress,
  { client, steps, prepare }: Pick<TutorialJourneyProps, 'client' | 'steps' | 'prepare'>,
  mounted: { current: boolean },
) {
  const step = result.steps[result.current];
  if (!step) throw new Error('Missing journey step');
  await prepare?.(step);
  if (!mounted.current) return result;
  const target = steps.find(item => item.id === step.id);
  if (!target || !hasTutorialTarget(target)) {
    throw new Error('Missing tutorial target for ' + step.id);
  }
  return result.visitedPages.includes(step.page) ? result : client.apply(result, 'seen');
}

function navigation(current: number, index: number): JourneyAction {
  if (index === 0) return 'restart';
  return index < current ? 'previous' : 'next';
}

export function TutorialJourney(props: TutorialJourneyProps) {
  return <JourneySession key={JSON.stringify([props.scope, props.id])} {...props} />;
}

function JourneySession({ client, id, steps, copy, prepare, onError }: TutorialJourneyProps) {
  const [state, setState] = useState<JourneyProgress>();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const busy = useRef(false);
  const mounted = useRef(false);
  const errorHandler = useRef(onError);
  errorHandler.current = onError;

  useEffect(() => {
    let live = true;
    mounted.current = true;
    client.read(id).then(result => {
      if (live) setState(result);
    }).catch(error => {
      if (live) {
        setFailed(true);
        errorHandler.current?.(error);
      }
    });
    return () => { live = false; mounted.current = false; };
  }, [client, id, attempt]);

  async function apply(op: JourneyAction) {
    if (busy.current || !state) return;
    busy.current = true;
    try {
      const result = await client.apply(state, op);
      if (!mounted.current) return;
      setOpen(false);
      setState(result);
      if (result.status === 'active') {
        const current = await ready(result, { client, steps, prepare }, mounted);
        if (mounted.current) {
          setState(current);
          setOpen(true);
        }
      }
    } catch (error) {
      if (mounted.current) {
        setOpen(false);
        setFailed(true);
        onError?.(error);
      }
    } finally {
      busy.current = false;
    }
  }

  if (failed) return <Button wrapLabel onClick={() => {
    setFailed(false);
    setState(undefined);
    retry(n => n + 1);
  }}>{copy.retry}</Button>;
  if (!state || state.status === 'completed') return null;
  const ordered = state.steps.map(ref => steps.find(step => step.id === ref.id))
    .filter((step): step is TutorialStep => Boolean(step));
  if (ordered.length !== state.steps.length) return null;
  if (!open) {
    const fresh = state.status === 'not_started';
    return <Button wrapLabel onClick={() => void apply(fresh ? 'start' : 'resume')}>
      {fresh ? copy.start : copy.resume}
    </Button>;
  }
  return <TutorialOverlay key={state.current} steps={ordered} copy={copy}
    initialStep={state.current} variant="spotlight" animated={false} allowSkip showProgress
    onNavigate={index => void apply(navigation(state.current, index))}
    onSkip={() => void apply('pause')} onComplete={() => void apply('complete')} />;
}
