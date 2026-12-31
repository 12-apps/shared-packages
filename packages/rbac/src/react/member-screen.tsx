'use client';

import type { JSX } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';

import { MemberProfile } from './member-profile';
import { resolveProfileTab } from './member-profile-view';
import { MemberView, type MemberScreenProps } from './member-view';

export type { MemberScreenProps } from './member-view';

/** One member's profile in a browser: the member from the route, the open tab from `?tab=`. */
export function MemberScreen(props: MemberScreenProps): JSX.Element {
  const routeParams = useParams();
  const [searchParams] = useSearchParams();
  return (
    <MemberView
      {...props}
      userId={props.userId ?? String(routeParams.userId ?? '')}
      initialTab={resolveProfileTab(searchParams.get('tab'))}
      Profile={MemberProfile}
    />
  );
}
