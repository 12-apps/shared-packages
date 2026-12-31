import {
  journeyPath, journeyPrefix, type JourneyDefinition, type JourneyProgress,
} from '../journey';
import type { OnboardingRepository } from '../repository';
import type { OnboardingStateSnapshot } from '../types';

import {
  foldApiError, messagesOf, ok, OnboardingApiError,
  type OnboardingRequest, type OnboardingRoute, type OnboardingServerConfig,
} from './context';

const validId = (value: string) => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}$/.test(value);

function catalog(definitions: readonly JourneyDefinition[]) {
  const entries = new Map<string, JourneyDefinition>();
  for (const { id, version, steps } of definitions) {
    if (!validId(id) || entries.has(id) || !Number.isSafeInteger(version) || version < 1) {
      throw new Error('Invalid or duplicate journey: ' + id);
    }
    const ids = new Set(steps.map(step => step.id));
    if (!steps.length || ids.size !== steps.length || steps.some(s => !validId(s.id) || !validId(s.page))) {
      throw new Error('Invalid journey steps: ' + id);
    }
    entries.set(id, { id, version, steps: steps.map(({ id, page }) => ({ id, page })) });
  }
  return entries;
}

function progress(definition: JourneyDefinition, row: OnboardingStateSnapshot | null): JourneyProgress {
  const current = definition.steps.findIndex(s => s.id === row?.step);
  if (!row || current < 0) return { ...definition, current: 0, status: 'not_started', visitedPages: [] };
  const pages = row.data.visitedPages;
  const visitedPages = Array.isArray(pages) ? pages.filter((v): v is string => typeof v === 'string') : [];
  const status = row.status === 'completed' ? 'completed' : row.data.paused ? 'paused' : 'active';
  return { ...definition, current, visitedPages, status };
}

function destination(state: JourneyProgress, op: unknown): number | undefined {
  const { current, status, steps } = state;
  if (op === 'start' && status === 'not_started') return 0;
  if (op === 'resume' && (status === 'paused' || status === 'active')) return current;
  if (status !== 'active') return undefined;
  return activeDestination(current, steps.length - 1, op);
}

function activeDestination(current: number, last: number, op: unknown) {
  switch (op) {
    case 'seen':
    case 'pause': return current;
    case 'restart': return 0;
    case 'next': return current < last ? current + 1 : undefined;
    case 'previous': return current > 0 ? current - 1 : undefined;
    case 'complete': return current === last ? current : undefined;
    default: return undefined;
  }
}

function operation(body: unknown, error: string) {
  if (!body || typeof body !== 'object' || Object.keys(body).length !== 3 ||
      !('op' in body && 'version' in body && 'step' in body)) {
    throw new OnboardingApiError(400, error);
  }
  return body;
}

function transition(state: JourneyProgress, input: unknown, error: string) {
  const body = operation(input, error);
  if (body.version !== state.version || body.step !== state.steps[state.current]?.id) {
    throw new OnboardingApiError(409, error);
  }
  const index = destination(state, body.op);
  const step = index === undefined ? undefined : state.steps[index];
  if (!step) throw new OnboardingApiError(400, error);
  return {
    step: step.id,
    status: body.op === 'complete' ? 'completed' as const : 'in_progress' as const,
    data: {
      paused: body.op === 'pause',
      visitedPages: body.op === 'seen' ? [...new Set([...state.visitedPages, step.page])] : state.visitedPages,
    },
  };
}

export function journeyRoutes(config: OnboardingServerConfig, repository: OnboardingRepository): OnboardingRoute[] {
  if (!config.journeys?.length) return [];
  const entries = catalog(config.journeys);

  async function handle({ params, actor, locale, body }: OnboardingRequest, write: boolean) {
    try {
      const definition = entries.get(params.journeyId ?? '');
      const messages = messagesOf(config, locale);
      if (!definition) throw new OnboardingApiError(404, messages.unknownFeature);
      const key = journeyPrefix + definition.id + ':' + definition.version;
      const identity = [actor.userId, actor.clientId, key] as const;
      const state = progress(definition, await repository.getOnboardingState(...identity));
      if (!write) return ok(state);
      const patch = transition(state, body, messages.invalidOperation);
      return ok(progress(definition, await repository.upsertOnboardingState(...identity, patch)));
    } catch (error) {
      return foldApiError(error);
    }
  }

  const path = journeyPath + '/:journeyId';
  return [
    { method: 'GET', path, handle: request => handle(request, false) },
    { method: 'PATCH', path, handle: request => handle(request, true) },
  ];
}
