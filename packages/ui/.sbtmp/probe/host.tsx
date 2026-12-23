import * as React from 'react';
import {
  SectionNav, sectionNavBarInset,
  type SectionNavAction, type SectionNavBadge, type SectionNavCopy, type SectionNavDestination,
  type SectionNavEntry, type SectionNavGroup, type SectionNavLinkComponent, type SectionNavMenu,
} from '../../src/components/navigation/SectionNav/index.native';
type Panel = { barInset: string };
export type Named = [SectionNavBadge, SectionNavEntry, SectionNavGroup, SectionNavMenu];
export function Host(p: { destinations: SectionNavDestination[]; primary?: SectionNavAction; copy: SectionNavCopy; link: SectionNavLinkComponent; compact: boolean }) {
  const inset: number = sectionNavBarInset({}, { compact: p.compact });
  void inset;
  // @ts-expect-error the known exception: docked-nav-panel's `barInset: string`, widened by FUT-7245
  const panel: Panel = { barInset: sectionNavBarInset({}, { compact: p.compact }) };
  void panel;
  return <SectionNav layout="bar" label="x" destinations={p.destinations} primary={p.primary} linkComponent={p.link} copy={p.copy} dataTestId="d" compact={p.compact} />;
}
