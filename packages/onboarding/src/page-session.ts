import { hasTutorialTarget, type TutorialStep } from '@12-apps/ui/feedback/TutorialOverlay';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { PageAction, PageProgress, PageTutorialClient } from './page-tutorial';

export interface PageSessionProps {
  client: PageTutorialClient;
  id: string;
  scope: string;
  /** Change when the host loads a new catalog while this page remains mounted. */
  version: number;
  steps: readonly TutorialStep[];
  onError: (error: unknown) => void;
  onMenuChange: (open: boolean) => void;
  prepare?: (stepId: string) => Promise<void>;
}

interface Presentation {
  replay?: boolean;
  steps: TutorialStep[];
  index: number;
  updates: boolean;
}

async function prepareCard(props: PageSessionProps, ids: readonly string[], current: string, updates: boolean) {
  const steps = ids.map(id => {
    const step = props.steps.find(item => item.id === id);
    if (!step) throw new Error('Missing localized step: ' + id);
    return step;
  });
  const index = ids.indexOf(current);
  await props.prepare?.(current);
  if (!steps[index] || !hasTutorialTarget(steps[index])) throw new Error('Missing tutorial target: ' + current);
  document.querySelector(steps[index].target!)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  return { steps, index, updates };
}

async function initial(props: PageSessionProps, state: PageProgress) {
  if (state.version !== props.version) throw new Error('Tutorial catalog has changed');
  if (state.status === 'not_started') return prepareCard(props, state.steps, state.current, false);
  if (state.updates.length) return prepareCard(props, state.updates, state.updates[0]!, true);
  return null;
}

function acknowledgement(card: Presentation, state: PageProgress, step: string) {
  if (card.replay) return 'replay';
  if (card.updates) return state.updates.includes(step) ? 'notice' : null;
  return state.current === step && state.seen.includes(step) ? null : 'seen';
}

function usePageSession(props: PageSessionProps) {
  const { client, id } = props;
  const latest = useRef(props);
  latest.current = props;
  const [state, setState] = useState<PageProgress>();
  const [card, setCard] = useState<Presentation | null>(null);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(false);
  const [attempt, retry] = useState(0);
  const busy = useRef(false);
  const live = useRef(false);
  const pending = useRef<Promise<PageProgress> | null>(null);
  const fail = useCallback((error: unknown) => {
    if (live.current) {
      setCard(null);
      setFailed(true);
      latest.current.onMenuChange(true);
    }
    latest.current.onError(error);
  }, []);

  useEffect(() => {
    let active = true;
    live.current = true;
    client.read(id).then(async result => {
      if (!active) return;
      const first = await initial(latest.current, result);
      if (!active) return;
      if (first) latest.current.onMenuChange(false);
      setState(result);
      setCard(first);
    }).catch(error => {
      if (active) fail(error);
      else latest.current.onError(error);
    });
    return () => { active = false; live.current = false; };
  }, [id, client, attempt, fail]);

  function shown() {
    if (!state || !card || pending.current) return;
    const step = card.steps[card.index]!.id;
    const op = acknowledgement(card, state, step);
    if (!op) return;
    const write = client.apply(state, op, step);
    pending.current = write;
    void write.catch(fail);
  }

  async function run(action: (s: PageProgress) => Promise<void>) {
    if (busy.current || !state) return;
    busy.current = true;
    setCard(null);
    try {
      const saved = await (pending.current ?? Promise.resolve(state)).catch(() => null);
      if (!saved || !live.current) return;
      pending.current = null;
      setState(saved);
      await action(saved);
    } catch (error) {
      fail(error);
    } finally {
      busy.current = false;
    }
  }

  return { state, card, hint, failed, shown, fail, live, run, setHint, setCard, setState,
    retry() { pending.current = null; setFailed(false); setState(undefined); retry(n => n + 1); } };
}

export function usePageActions(props: PageSessionProps) {
  const session = usePageSession(props);
  const { card, live, run, setCard, setHint, setState } = session;
  const { onMenuChange, client } = props;
  const lost = useCallback(() => session.fail(new Error('Tutorial target disappeared')), [session.fail]);

  async function applyControl(state: PageProgress, op: 'pause' | 'complete' | 'resume') {
    if (!card?.updates || op === 'resume') return client.apply(state, op);
    if (state.status !== 'completed') return state;
    if (op === 'pause') return props.client.apply(state, 'pauseNotice', card.steps[card.index]!.id);
    if (state.pausedNotice) return props.client.apply(state, 'finishNotice', state.pausedNotice);
    return state;
  }

  async function reopen(state: PageProgress, replay: boolean) {
    const ids = replay ? state.catalog : [state.pausedNotice!, ...state.updates];
    const prepared = await prepareCard(props, ids, ids[0]!, !replay);
    if (!live.current) return;
    setHint(false);
    onMenuChange(false);
    setCard({ ...prepared, replay });
  }

  function control(op: Extract<PageAction, 'pause' | 'complete' | 'resume' | 'reset'>) {
    void run(async state => {
      if (op === 'reset' || (op === 'resume' && state.pausedNotice)) {
        return reopen(state, op === 'reset');
      }
      const ending = op === 'pause' || op === 'complete';
      const next = await applyControl(state, op);
      if (!live.current) return;
      setState(next);
      setHint(op === 'pause');
      if (op === 'pause') onMenuChange(true);
      if (ending) return;
      onMenuChange(false);
      const prepared = await prepareCard(props, next.steps, next.current, false);
      if (live.current) setCard(prepared);
    });
  }

  function navigate(index: number) {
    if (!card) return;
    void run(async () => {
      const ids = card.steps.map(step => step.id);
      const prepared = await prepareCard(props, ids, ids[index]!, card.updates);
      if (live.current) setCard(prepared);
    });
  }
  return { ...session, lost, control, navigate };
}
