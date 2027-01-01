import * as React from 'react';

import { resolveContrast } from '../../../tokens/contrast.core';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { readingsAcross } from '../../form/Button/__tests__/Button.disabled.cases';

/**
 * THE OUTLINED ACTION OF A STATE (FUT-8231): the retry of an `ErrorState`, the second action of an `EmptyState` and the
 * edit toggle of a `SectionOnboarding` read at the number their theme declares, word, glyph and line.
 */

const MODES = ['light', 'dark'] as const;
const BRANDS = { stock: undefined, pale: { primary: '#ffe45c', danger: '#ff8a80', warning: '#ffd54f' }, deep: { primary: '#24507a', danger: '#7a1f1f', warning: '#7a4a00' } };

export const THEMES = [4.5, 7].flatMap((text) =>
  MODES.flatMap((mode) =>
    Object.entries(BRANDS).map(([brand, palette]) => ({
      name: `${brand} ${mode} at ${text}`,
      theme: { ...createUiTheme({ mode, ...(palette && { palette }) }), contrast: { text } },
    }))));

/** Each action by the test id of its button, drawn with the components of one renderer. */
export const actionsOf = ({ ErrorState, EmptyState, SectionOnboarding }: {
  ErrorState: React.ComponentType<{ message: string; onRetry: () => void; severity: 'error' | 'warning' }>;
  EmptyState: React.ComponentType<{ title: string; variant: 'action'; secondaryAction: { label: string; onClick: () => void } }>;
  SectionOnboarding: React.ComponentType<{ status: 'configured'; title: string; description: string; editLabel: string; startLabel: string; collapseLabel: string; onStart: () => void; children: React.ReactNode }>;
}): [string, React.ReactElement][] => {
  const act = (): void => undefined;
  return [
    ['error-state-retry-button', <ErrorState key="error" message="x" onRetry={act} severity="error" />],
    ['error-state-retry-button', <ErrorState key="warning" message="x" onRetry={act} severity="warning" />],
    ['empty-state-secondary-action', <EmptyState key="empty" title="x" variant="action" secondaryAction={{ label: 'y', onClick: act }} />],
    ['section-onboarding-edit-toggle', <SectionOnboarding key="section" status="configured" title="x" editLabel="z" startLabel="s" collapseLabel="c" description="y" onStart={act}>{'form'}</SectionOnboarding>],
  ];
};

/** The grounds a state is laid on: the page, a paper, and by night one a Card lifts. */
export const groundsOf = ({ mode, palette: { background } }: UiTheme): string[] =>
  [background.default, background.paper, ...(mode === 'dark' ? [raisedEdgeColor(background.paper, 1)] : [])];

/** The parts of `drawn` that miss their number on a ground of `theme`, under `fills`. */
export const missedOn = (theme: (typeof THEMES)[number]['theme'], drawn: { word: string; line: string; glyph?: string }, fills: readonly string[] = []): string[] => {
  const numbers = resolveContrast(theme.contrast);
  const needs = { word: numbers.text, line: numbers.nonText, glyph: numbers.nonText };
  return (Object.keys(needs) as (keyof typeof needs)[]).flatMap((part) => {
    const ink = drawn[part];
    if (ink === undefined) return [];
    const ratio = readingsAcross(ink, fills, groundsOf(theme)).low;
    return ratio < needs[part] ? [`${part} ${ink} ${ratio.toFixed(2)}`] : [];
  });
};
