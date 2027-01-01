/** A page has a stable key across revisions. Reuse a step ID only for the same teaching point. */
export interface PageTutorialDefinition {
  id: string;
  version: number;
  steps: readonly string[];
}

export interface PageProgress extends PageTutorialDefinition {
  catalog: readonly string[];
  pausedNotice?: string;
  revision: number;
  status: 'not_started' | 'active' | 'paused' | 'completed';
  current: string;
  seen: string[];
  updates: string[];
}

export type PageAction = 'seen' | 'replay' | 'notice' | 'pauseNotice' | 'finishNotice' | 'resume' | 'pause' | 'complete' | 'reset';
export const pagePath = '/onboarding/pages';

export interface PageTutorialClient {
  read(id: string): Promise<PageProgress>;
  apply(state: PageProgress, op: PageAction, step?: string): Promise<PageProgress>;
}
