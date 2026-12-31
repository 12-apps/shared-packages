import type { OnboardingApiStoreConfig } from './api-store';
import { journeyPath, type JourneyAction, type JourneyProgress } from './journey';

export interface JourneyClient {
  read(id: string): Promise<JourneyProgress>;
  apply(state: JourneyProgress, op: JourneyAction): Promise<JourneyProgress>;
}

export function createJourneyClient({
  apiBase, fetchImpl = fetch,
}: Pick<OnboardingApiStoreConfig, 'apiBase' | 'fetchImpl'>): JourneyClient {
  async function request(id: string, body?: object): Promise<JourneyProgress> {
    const url = apiBase + journeyPath + '/' + encodeURIComponent(id);
    const response = await fetchImpl(url, body ? {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    } : { cache: 'no-store' });
    if (!response.ok) throw new Error('Journey request failed: ' + response.status);
    return (await response.json()).data;
  }

  return {
    read: id => request(id),
    apply: (state, op) => request(state.id, {
      ...(op === 'seen' ? { expectedPages: state.visitedPages } : {}),
      op, version: state.version, step: state.steps[state.current]?.id,
    }),
  };
}
