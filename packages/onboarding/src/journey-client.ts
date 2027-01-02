import { pagePath, type PageTutorialClient, type PageProgress } from './page-tutorial';
import type { OnboardingApiStoreConfig } from './api-store';
import { journeyPath, type JourneyAction, type JourneyProgress } from './journey';

export interface JourneyClient {
  read(id: string): Promise<JourneyProgress>;
  apply(state: JourneyProgress, op: JourneyAction): Promise<JourneyProgress>;
}

function transport<T>(path: string, {
  apiBase, fetchImpl = fetch,
}: Pick<OnboardingApiStoreConfig, 'apiBase' | 'fetchImpl'>) {
  return async (id: string, body?: object): Promise<T> => {
    const url = apiBase + path + '/' + encodeURIComponent(id);
    const response = await fetchImpl(url, body ? {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : { cache: 'no-store' });
    if (!response.ok) throw new Error('Journey request failed: ' + response.status);
    return (await response.json()).data;
  };
}

type ClientConfig = Pick<OnboardingApiStoreConfig, 'apiBase' | 'fetchImpl'>;

export function createPageTutorialClient(config: ClientConfig): PageTutorialClient {
  const request = transport<PageProgress>(pagePath, config);
  return {
    read: id => request(id),
    apply: ({ id, version, revision, current }, op, step = current) =>
      request(id, { version, revision, step, op }),
  };
}

export function createJourneyClient(config: ClientConfig): JourneyClient {
  const request = transport<JourneyProgress>(journeyPath, config);

  return {
    read: id => request(id),
    apply: (state, op) => request(state.id, {
      ...(op === 'seen' ? { expectedPages: state.visitedPages } : {}),
      op, version: state.version, step: state.steps[state.current]?.id,
    }),
  };
}
