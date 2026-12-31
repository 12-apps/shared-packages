'use client';

import { useEffect, useRef, useState, type ComponentType, type JSX, type ReactNode } from 'react';

import { EmptyState } from '@12-apps/ui/data-display/EmptyState';
import { ErrorState } from '@12-apps/ui/data-display/ErrorState';
import { LoadingState } from '@12-apps/ui/data-display/LoadingState';

import type { MemberDetailWire, RbacApiClient } from './api';
import type { RbacWebCopy } from './copy';
import { heldRoleLabels, heldRoles } from './held-roles';
import type { RbacLabels } from './labels';
import type { MemberProfileProps, MemberProfileView, ProfileTab } from './member-profile-view';
import { reportError } from './network-team/report-error';
import type { NetworkErrorReporter } from './network-team/types';

/**
 * The member profile's container: reads `GET /team/:userId` and hands the pure
 * view a fully formatted record.
 *
 * A 404 is a TERMINAL answer, not an error — the id is not a member of this
 * tenant, or the caller may not read the roster, and the endpoint deliberately
 * answers both the same way. It renders the not-found state rather than a
 * failure with a retry, because retrying cannot change either.
 */

export interface MemberScreenProps {
  api: RbacApiClient;
  labels: RbacLabels;
  copy: RbacWebCopy;
  /**
   * Format the two timestamps. REQUIRED: a date's presentation is a locale
   * decision and the host owns its locale, so an `Intl.DateTimeFormat` in here
   * would be this package quietly choosing one for every adopter.
   */
  formatters: {
    /** The join date — a date, no time. */
    date: (iso: string) => string;
    /** The last sign-in — a date AND a time; the reader wants both. */
    dateTime: (iso: string) => string;
  };
  breadcrumb?: readonly { label: string; href?: string }[];
  /**
   * The host's own section on the details tab, given the loaded member.
   *
   * What a person may actually DO is the obvious example: this package knows
   * the roles they hold and nothing about what those roles carry, because the
   * catalog is the host's. Absent, the tab renders exactly as it always has.
   */
  renderExtra?: (member: MemberDetailWire) => ReactNode;
  /**
   * The member to show. Omitted, it is read from the route's `userId` param —
   * the shape `manifest/web` declares. A host routing the screen some other way
   * passes it in rather than being forced into that param name. A React Native
   * app has no route to read: with none passed, the screen says the member was
   * not found.
   */
  userId?: string;
  /**
   * The host's reporter for an unexpected error (ADR 0440): a failed member
   * read reaches it after the screen has worded the failure. A 404 is the
   * not-found answer, not a failure, and is never reported. Absent, nothing is
   * reported.
   */
  onError?: NetworkErrorReporter | undefined;
}

/** Distinguishes "not a member" from every other failure. */
function isNotFound(error: unknown): boolean {
  const status = (error as { status?: unknown })?.status;
  return status === 404 || (error instanceof Error && / 404 /.test(` ${error.message} `));
}

interface MemberState {
  member: MemberDetailWire | null;
  notFound: boolean;
  /** The read failed; the view words it, the cause goes to the reporter only. */
  failed: boolean;
}

const NOBODY: MemberState = { member: null, notFound: true, failed: false };

function useMember(
  api: RbacApiClient,
  userId: string,
  onError: NetworkErrorReporter | undefined,
): {
  state: MemberState;
  loading: boolean;
  refresh: () => void;
} {
  const [state, setState] = useState<MemberState>({
    member: null,
    notFound: false,
    failed: false,
  });
  const [nonce, setNonce] = useState(0);
  // The newest reporter, kept out of the read's dependencies: a host that
  // passes an inline arrow must not set off a read on every render.
  const reporter = useRef(onError);
  useEffect(() => {
    reporter.current = onError;
  }, [onError]);

  useEffect(() => {
    let live = true;
    if (!userId) return undefined;
    api
      .getMember(userId)
      .then((member) => {
        if (live) setState({ member, notFound: false, failed: false });
      })
      .catch((cause: unknown) => {
        if (!live) return;
        if (isNotFound(cause)) {
          setState({ member: null, notFound: true, failed: false });
          return;
        }
        setState({ member: null, notFound: false, failed: true });
        reportError(reporter.current, cause, 'member-load');
      });
    return () => {
      live = false;
    };
  }, [api, userId, nonce]);

  // No id is nobody: said at once, and nothing is asked of the server.
  if (!userId) return { state: NOBODY, loading: false, refresh: () => undefined };
  return {
    state,
    loading: state.member === null && !state.notFound && !state.failed,
    refresh: () => setNonce((value) => value + 1),
  };
}

/** Wire detail → the formatted view the pure profile renders. */
function toView(
  member: MemberDetailWire,
  labels: RbacLabels,
  formatters: MemberScreenProps['formatters'],
  emptyValue: string,
): MemberProfileView {
  const { role, customRoles, customRoleNames: ownRoles } = member;
  return {
    userId: member.userId,
    name: member.name,
    email: member.email,
    image: member.image,
    // One list: the wire still splits `role` from `customRoles`, but a member
    // holds all of them equally.
    roleLabels: heldRoleLabels({ role, roles: heldRoles(role, customRoles), ownRoles }, labels),
    memberSinceLabel: formatters.date(member.memberSince),
    lastLoginLabel: member.lastLoginAt ? formatters.dateTime(member.lastLoginAt) : emptyValue,
  };
}

/** The read and its three answers, the same on every device. */
export function MemberView(
  props: Omit<MemberScreenProps, 'userId'> & {
    /** The member to read; '' is none, answered as not found with nothing asked. */
    userId: string;
    initialTab: ProfileTab;
    /** The profile, drawn with this device's way of keeping the open tab. */
    Profile: ComponentType<MemberProfileProps>;
  },
): JSX.Element {
  const { api, labels, copy, formatters, userId, Profile } = props;
  const words = copy.memberProfile;
  const { state, loading, refresh } = useMember(api, userId, props.onError);

  if (loading) return <LoadingState dataTestId="member-profile-loading" />;
  if (state.notFound) {
    return (
      <EmptyState
        variant="minimal"
        title={words.notFoundTitle}
        description={words.notFoundBody}
        dataTestId="member-not-found"
      />
    );
  }
  if (state.failed || state.member === null) {
    return (
      <ErrorState
        message={words.loadFailed}
        retryLabel={words.retryAction}
        onRetry={refresh}
      />
    );
  }

  return (
    <Profile
      member={toView(state.member, labels, formatters, words.emptyValue)}
      copy={copy}
      initialTab={props.initialTab}
      breadcrumb={props.breadcrumb}
      extra={props.renderExtra?.(state.member)}
    />
  );
}
