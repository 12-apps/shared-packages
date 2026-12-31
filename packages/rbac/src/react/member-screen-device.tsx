'use client';

import type { JSX } from 'react';

import { MemberProfile } from './member-profile-view';
import { MemberView, type MemberScreenProps } from './member-view';

export type { MemberScreenProps } from './member-view';

/**
 * One member's profile in a React Native app: the member the host hands in,
 * opened on the details. The open tab lasts while the screen is mounted.
 */
export function MemberScreen(props: MemberScreenProps): JSX.Element {
  return (
    <MemberView {...props} userId={props.userId ?? ''} initialTab="details" Profile={MemberProfile} />
  );
}
