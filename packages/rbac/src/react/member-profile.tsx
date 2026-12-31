'use client';

import type { JSX } from 'react';

import {
  MemberProfile as ProfileView,
  type MemberProfileProps,
  type ProfileTab,
} from './member-profile-view';

export type { MemberProfileView } from './member-profile-view';

function writeTab(tab: ProfileTab): void {
  const params = new URLSearchParams(window.location.search);
  if (tab === 'details') params.delete('tab');
  else params.set('tab', tab);
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
}

/**
 * A member's tabbed profile in a browser. The active tab is mirrored to `?tab=`
 * so the view is shareable and survives a refresh — written with
 * `history.replaceState` rather than a router navigation because every tab body
 * is client-rendered, and a route change would needlessly re-run the read.
 */
export function MemberProfile(props: MemberProfileProps): JSX.Element {
  return <ProfileView {...props} onTab={writeTab} />;
}
