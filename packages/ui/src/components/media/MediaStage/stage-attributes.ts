import type { StageDataProps } from './MediaStage.base';
import { resolveTestId, type TestIdProps } from '../../../platform/test-id';

/** The test id (or its default) and the caller's `data-*` attributes, for the element a piece is. */
export function stageAttributes(props: TestIdProps & StageDataProps, fallback: string): Record<string, string | undefined> {
  const data = Object.entries(props).filter(([name]) => name.startsWith('data-'));
  return { ...Object.fromEntries(data), 'data-testid': resolveTestId(props, fallback) };
}

/** How a picture is announced: under its words, or not at all. */
export const spokenAs = (alt: string | undefined): { 'aria-label': string } | { 'aria-hidden': true } =>
  alt ? { 'aria-label': alt } : { 'aria-hidden': true };
