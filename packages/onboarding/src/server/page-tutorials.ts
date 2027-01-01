import { journeyPrefix } from '../journey';
import { pagePath, type PageProgress, type PageTutorialDefinition } from '../page-tutorial';
import type { OnboardingRepository } from '../repository';
import type { OnboardingStateSnapshot } from '../types';

import {
  foldApiError, messagesOf, ok, OnboardingApiError,
  type OnboardingRequest, type OnboardingRoute, type OnboardingServerConfig,
} from './context';
import { persist, validId } from './journeys';

function pageCatalog(pages: readonly PageTutorialDefinition[]) {
  const result = new Map<string, PageTutorialDefinition>();
  for (const { id, version, steps } of pages) {
    if (!validId(id) || result.has(id) || !Number.isSafeInteger(version) || version < 1) {
      throw new Error('Invalid tutorial page: ' + id);
    }
    if (!steps.length || new Set(steps).size !== steps.length || !steps.every(validId)) {
      throw new Error('Invalid steps for page: ' + id);
    }
    result.set(id, { id, version, steps: [...steps] });
  }
  return result;
}

function ids(input: unknown): string[] {
  return Array.isArray(input) ? input.filter((x): x is string => typeof x === 'string') : [];
}

function snapshot(page: PageTutorialDefinition, row: OnboardingStateSnapshot | null): PageProgress {
  const first = page.steps[0]!;
  const catalog = page.steps;
  if (!row) return { ...page, catalog, current: first, revision: 0, status: 'not_started', seen: [], updates: [] };
  const seen = ids(row.data.seen);
  const track = new Set(ids(row.data.track));
  const remaining = page.steps.filter(id => track.has(id));
  const steps = remaining.length || row.status === 'completed' ? remaining : [...page.steps];
  const current = row.step && steps.includes(row.step) ? row.step : (steps[0] ?? first);
  const status = row.status === 'completed' ? 'completed' : row.data.paused ? 'paused' : 'active';
  const updates = page.steps.filter(id => !track.has(id) && !seen.includes(id));
  const pausedNotice = catalog.find(id => id === row.data.pausedNotice && !track.has(id));
  return { ...page, catalog, pausedNotice, status, current, steps, seen, updates, revision: Number(row.data.revision) };
}

function checkRevision(state: PageProgress, version: unknown, revision: unknown, error: string) {
  if (version !== state.version || revision !== state.revision) throw new OnboardingApiError(409, error);
}

function parse(body: unknown, state: PageProgress, error: string) {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 4 ||
    !('version' in body && 'revision' in body && 'step' in body && 'op' in body)) {
    throw new OnboardingApiError(400, error);
  }
  if (typeof body.step !== 'string') throw new OnboardingApiError(400, error);
  checkRevision(state, body.version, body.revision, error);
  return { op: body.op, step: body.step };
}

function canShow(state: PageProgress, step: string) {
  if (state.status === 'not_started') return step === state.current;
  if (state.status !== 'active' || !state.steps.includes(step)) return false;
  return step === state.steps[0] || Math.abs(state.steps.indexOf(step) - state.steps.indexOf(state.current)) <= 1;
}

function noticeControl(state: PageProgress, step: string, op: unknown, error: string) {
  if (state.status === 'completed' && op === 'pauseNotice' && state.seen.includes(step)
    && state.catalog.includes(step) && !state.steps.includes(step)) return { ...state, pausedNotice: step };
  if (op === 'finishNotice' && state.pausedNotice === step) return { ...state, pausedNotice: undefined };
  throw new OnboardingApiError(400, error);
}

function enroll(state: PageProgress, page: PageTutorialDefinition, op: unknown, step: string, error: string) {
  if (op === 'replay' && step !== page.steps[0]) throw new OnboardingApiError(409, error);
  const seen = op === 'reset' ? [] : [step];
  return { ...state, steps: page.steps, current: page.steps[0]!, seen, status: 'active', pausedNotice: undefined, enroll: true };
}

function change(state: PageProgress, body: unknown, page: PageTutorialDefinition, error: string) {
  const { op, step } = parse(body, state, error);
  if (op === 'pauseNotice' || op === 'finishNotice') return noticeControl(state, step, op, error);
  if (op === 'reset' || op === 'replay') return enroll(state, page, op, step, error);
  if (op === 'notice' && state.updates[0] === step) return { ...state, seen: [...state.seen, step] };
  if (op === 'seen' && canShow(state, step)) {
    return { ...state, current: step, seen: [...new Set([...state.seen, step])], status: 'active' };
  }
  if (state.current !== step) throw new OnboardingApiError(409, error);
  return control(state, op, error);
}

function control(state: PageProgress, op: unknown, error: string) {
  if (op === 'resume' && (state.status === 'active' || state.status === 'paused')) {
    return { ...state, status: 'active' };
  }
  if (state.status !== 'active') throw new OnboardingApiError(400, error);
  if (op === 'pause') return { ...state, status: 'paused' };
  if (op === 'complete' && state.current === state.steps.at(-1) && state.seen.includes(state.current)) {
    return { ...state, status: 'completed' };
  }
  throw new OnboardingApiError(400, error);
}

export function pageRoutes(config: OnboardingServerConfig, repository: OnboardingRepository): OnboardingRoute[] {
  if (!config.pageTutorials?.length) return [];
  const catalog = pageCatalog(config.pageTutorials);
  async function handle({ params, actor, body, locale }: OnboardingRequest, write: boolean) {
    try {
      const messages = messagesOf(config, locale);
      const page = catalog.get(params.pageId ?? '');
      if (!page) throw new OnboardingApiError(404, messages.unknownFeature);
      const featureKey = journeyPrefix + 'page:' + page.id + ':current';
      const prior = await repository.getOnboardingState(actor.userId, actor.clientId, featureKey);
      const state = snapshot(page, prior);
      if (!write) return ok(state);
      const next = change(state, body, page, messages.invalidOperation);
      const track = !prior || 'enroll' in next ? page.steps : ids(prior.data.track);
      const data = { track, pausedNotice: next.pausedNotice ?? null, seen: next.seen, revision: state.revision + 1, paused: next.status === 'paused' };
      const status = next.status === 'completed' ? 'completed' : 'in_progress';
      const patch = { status, step: next.current, data } as const;
      const identity = { userId: actor.userId, clientId: actor.clientId, featureKey };
      await persist((await config.db()).onboardingState, identity, prior, patch, messages.invalidOperation, prior?.completedAt);
      return ok(snapshot(page, { ...patch, featureKey, startedAt: null, completedAt: null }));
    } catch (error) {
      return foldApiError(error);
    }
  }
  const path = pagePath + '/:pageId';
  return [
    { method: 'GET', path, handle: request => handle(request, false) },
    { method: 'PATCH', path, handle: request => handle(request, true) },
  ];
}
