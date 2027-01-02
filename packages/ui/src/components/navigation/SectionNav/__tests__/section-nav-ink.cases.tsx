/** What `SectionNav` draws, for the readings of both renderers (FUT-8241). */
import type * as React from 'react';

import type { Draws } from '../../../../test-utils/__tests__/contrast-grid';
import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import type { SectionNavAction, SectionNavDestination } from '../SectionNav.base';

/** What either renderer's bar takes. */
interface BarProps {
  layout: 'bar';
  label: string;
  destinations: SectionNavDestination[];
  primary?: SectionNavAction;
  copy: typeof EN_US_SECTION_NAV_COPY;
  compact?: boolean;
}
export type Bar = React.ComponentType<BarProps>;

const act = (): void => undefined;

/** One slot of each look a live slot has. */
export const destinationsWith = (icon: React.ReactNode): SectionNavDestination[] => [
  { id: 'lit', label: 'Lit', icon, active: true, onSelect: act, quietBadge: 4 },
  { id: 'idle', label: 'Idle', icon, onSelect: act, badge: 3 },
  { id: 'plain', label: 'Plain', icon, onSelect: act },
];

/** The same slots with no words: a compact bar folds them out of sight. */
const wordless = (icon: React.ReactNode): SectionNavDestination[] => destinationsWith(icon).map((slot) => ({ ...slot, label: '' }));

export const primaryWith = (icon: React.ReactNode, more: Partial<SectionNavAction> = {}): SectionNavAction => ({ label: 'Add', icon, onSelect: act, ...more });

/** The bars both renderers draw. */
export const barDraws = (SectionNav: Bar, icon: React.ReactNode): Draws => ({
  bar: <SectionNav layout="bar" label="bar" destinations={destinationsWith(icon)} primary={primaryWith(icon)} copy={EN_US_SECTION_NAV_COPY} />,
  'compact bar': <SectionNav layout="bar" label="compact bar" destinations={wordless(icon)} primary={primaryWith(icon, { label: '' })} copy={EN_US_SECTION_NAV_COPY} compact />,
});
