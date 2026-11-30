/**
 * A slot's QUIET badge: a second, neutral count beside the badge — work that
 * waits but asks nothing of the viewer. Never summed into `badge`.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { SectionNav } from '../SectionNav';
import { menuQuietCount } from '../SectionNav.helpers';
import type { SectionNavDestination, SectionNavMenu } from '../SectionNav.types';

afterEach(cleanup);

const icon = <svg data-testid="icon" />;

const DESTINATIONS: SectionNavDestination[] = [
  { id: 'plain', label: 'Plain', icon, href: '/plain', badge: 2 },
  { id: 'quiet', label: 'Quiet', icon, href: '/quiet', quietBadge: 5 },
  { id: 'both', label: 'Both', icon, href: '/both', badge: 3, quietBadge: 12 },
  { id: 'zero', label: 'Zero', icon, href: '/zero', quietBadge: 0 },
  { id: 'host', label: 'Host', icon, href: '/host', quietBadge: 4, quietBadgeLabel: (n) => `${n} on the line` },
];

const MORE: SectionNavMenu = {
  label: 'More',
  icon,
  title: 'More',
  quietBadgeLabel: (n) => `${n} waiting in more`,
  groups: [
    {
      id: 'g',
      entries: [
        { id: 'a', label: 'A', icon, href: '/a', badge: 1, quietBadge: 2 },
        { id: 'b', label: 'B', icon, href: '/b', quietBadge: 3 },
      ],
    },
  ],
};

function renderBar(more?: SectionNavMenu): void {
  render(
    <SectionNav layout="bar" label="Ops" destinations={DESTINATIONS} more={more} copy={EN_US_SECTION_NAV_COPY} dataTestId="nav" />,
  );
}

describe('SectionNav quiet badge', () => {
  it('draws none when there is no quiet badge, or it is zero', () => {
    renderBar();
    expect(screen.queryAllByTestId('nav-dest-plain-badge-quiet')).toHaveLength(0);
    expect(screen.queryAllByTestId('nav-dest-zero-badge-quiet')).toHaveLength(0);
    expect(screen.getByTestId('nav-dest-plain-badge')).toHaveTextContent('2');
  });

  it('draws alone when the slot has no badge', () => {
    renderBar();
    expect(screen.getByTestId('nav-dest-quiet-badge-quiet')).toHaveTextContent('5');
    expect(screen.queryAllByTestId('nav-dest-quiet-badge')).toHaveLength(0);
  });

  it('draws both pills, each with its own number, never summed', () => {
    renderBar();
    expect(screen.getByTestId('nav-dest-both-badge')).toHaveTextContent('3');
    expect(screen.getByTestId('nav-dest-both-badge-quiet')).toHaveTextContent('12');
  });

  it('rolls the last slot up from its entries, apart from the badge', () => {
    renderBar(MORE);
    expect(menuQuietCount(MORE)).toBe(5);
    expect(menuQuietCount(undefined)).toBeUndefined();
    expect(screen.getByTestId('nav-more-badge')).toHaveTextContent('1');
    expect(screen.getByTestId('nav-more-badge-quiet')).toHaveTextContent('5');
  });

  it('puts both counts in the slot link name, in the copy or the host words', () => {
    renderBar(MORE);
    expect(screen.getByRole('link', { name: /Both/ })).toHaveAccessibleName('3 pending 12 queued Both');
    expect(screen.getByRole('link', { name: /Quiet/ })).toHaveAccessibleName('5 queued Quiet');
    expect(screen.getByRole('link', { name: /Host/ })).toHaveAccessibleName('4 on the line Host');
    expect(screen.getByLabelText('5 waiting in more')).toBeInTheDocument();
  });

  it('inks the quiet count in the primary text colour, which holds 4.5:1 on its fill', () => {
    renderBar();
    // `text.secondary` read 4.0:1 light / 3.5:1 dark in a branded host theme (FUT-5563 review).
    expect(getComputedStyle(screen.getByTestId('nav-dest-quiet-badge-quiet')).color).toBe('rgba(0, 0, 0, 0.87)');
  });
});
