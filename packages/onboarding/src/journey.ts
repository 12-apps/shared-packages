export interface JourneyDefinition {
  id: string;
  version: number;
  steps: readonly { id: string; page: string }[];
}

export interface JourneyProgress extends JourneyDefinition {
  status: 'not_started' | 'active' | 'paused' | 'completed';
  current: number;
  visitedPages: string[];
}

export type JourneyAction = 'start' | 'seen' | 'resume' | 'pause' | 'next' | 'previous' | 'restart' | 'complete';
export const journeyPrefix = 'journey:';
export const journeyPath = '/onboarding/journeys';
