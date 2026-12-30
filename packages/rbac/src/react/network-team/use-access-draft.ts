'use client';

import { useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';

import type { Input } from '@12-apps/ui/form/Input';

import { reportError } from './report-error';

import {
  blocksOf,
  diffAccesses,
  draftIsComplete,
  mergeAccesses,
  moveBlock,
  newBlock,
  toggleRole,
  type AccessBlock,
} from './access-draft';
import type { NetworkTeamCopy } from './copy';
import { offeredPlaces, type PlaceTree } from './tree';
import type {
  NetworkAccess,
  NetworkInvite,
  NetworkPerson,
  NetworkTeamPort,
  NetworkTeamSnapshot,
  NetworkTeamWriteResult,
} from './types';

/** What the panel is open on: a person, an invite, or a new invite. */
/**
 * Why the panel's last act did not land, each with its own title (E19-11):
 * the server refused it, its answer was lost (it may have been saved), or the
 * e-mail already has an invite (nothing was tried).
 */
export interface AccessFailure {
  kind: 'refused' | 'lost' | 'already-invited';
  message: string;
}

export type NetworkTeamPanelTarget =
  | { kind: 'person'; person: NetworkPerson }
  | { kind: 'invite'; invite: NetworkInvite }
  | { kind: 'new' };

export interface AccessDraftOptions {
  target: NetworkTeamPanelTarget;
  copy: NetworkTeamCopy;
  tree: PlaceTree;
  snapshot: NetworkTeamSnapshot;
  port: NetworkTeamPort;
  /** The role "+ Outro acesso" ticks when the viewer may give it (C-Q5). */
  defaultRole: string | null;
  /** The place filter's place, where a new access starts; null is the root. */
  startPlaceId: string | null;
  notify: (message: string) => void;
  /** A write went through: the screen reads again and closes the panel. */
  onDone: () => void;
  /**
   * A write's answer was lost: it may have applied, so the screen reads again
   * and the panel stays open on its draft. A retry is then made against what
   * the list shows, never against the old one (a second invite, a stale diff).
   */
  onLost: () => void;
  onClose: () => void;
}

/** What the panel can send. */
type AccessWrite = 'save' | 'resend' | 'cancel-invite';

export interface AccessDraft {
  blocks: readonly AccessBlock[];
  /** Per block, whether it is at a place the viewer does not manage (R-Q5): shown, never changed. */
  locked: readonly boolean[];
  email: string;
  setEmail: (email: string) => void;
  emailRef: RefObject<ComponentRef<typeof Input> | null>;
  busy: boolean;
  /** Which write is running: its button says so, and keeps the focus. */
  writing: AccessWrite | null;
  /** The last act that did not land, by kind: a refusal, a lost answer, a known invite. */
  failure: AccessFailure | null;
  complete: boolean;
  add: () => void;
  move: (index: number, placeId: string) => void;
  toggle: (index: number, role: string, checked: boolean) => void;
  remove: (index: number) => void;
  save: () => void;
  resend: () => void;
  cancelInvite: () => void;
}

function accessesOf(target: NetworkTeamPanelTarget): readonly NetworkAccess[] {
  if (target.kind === 'person') return target.person.accesses;
  if (target.kind === 'invite') return target.invite.accesses;
  return [];
}

/** Where a new access starts: the filter's place, if the viewer may give there (R-Q5). */
function startPlace(options: AccessDraftOptions): string | null {
  const offered = offeredPlaces(options.tree, options.snapshot.viewer).map((place) => place.id);
  const wanted = options.startPlaceId ?? options.tree.rootId;
  if (wanted !== null && offered.includes(wanted)) return wanted;
  return offered[0] ?? null;
}

function freshBlock(options: AccessDraftOptions): AccessBlock[] {
  const placeId = startPlace(options);
  if (placeId === null) return [];
  const { roles, viewer } = options.snapshot;
  return [newBlock(placeId, options.defaultRole, roles, viewer.grantableRoles, options.tree)];
}

/**
 * One write at a time: which one runs, and what it says when it does not go
 * through (the server's sentence, or the lost answer, which reads the list again).
 */
function useWrite(options: AccessDraftOptions) {
  const [writing, setWriting] = useState<AccessWrite | null>(null);
  const [failure, setFailure] = useState<AccessFailure | null>(null);
  const run = async (which: AccessWrite, write: () => Promise<NetworkTeamWriteResult>, notice: string): Promise<void> => {
    setWriting(which);
    setFailure(null);
    try {
      const result = await write();
      if (result.ok) {
        options.notify(notice);
        options.onDone();
      } else {
        setFailure({ kind: 'refused', message: result.message });
      }
    } catch (error) {
      setFailure({ kind: 'lost', message: options.copy.panel.lostAnswer });
      options.onLost();
      reportError(options.port.onError, error, 'network-team-write');
    } finally {
      setWriting(null);
    }
  };
  return { writing, failure, setFailure, run };
}

/** The panel's state and its acts; the panel only draws it. */
export function useAccessDraft(options: AccessDraftOptions): AccessDraft {
  const { target, copy, port, snapshot, tree } = options;
  const [blocks, setBlocks] = useState<AccessBlock[]>(() =>
    target.kind === 'new' ? freshBlock(options) : blocksOf(accessesOf(target)),
  );
  const [email, setEmail] = useState('');
  const { writing, failure, setFailure, run } = useWrite(options);
  const emailRef = useRef<ComponentRef<typeof Input> | null>(null);

  const offered = useMemo(
    () => new Set(offeredPlaces(tree, snapshot.viewer).map((place) => place.id)),
    [tree, snapshot.viewer],
  );
  const locked = blocks.map((block) => !offered.has(block.placeId));
  const update = (index: number, change: (block: AccessBlock) => AccessBlock): void =>
    setBlocks((current) =>
      current.map((block, at) => (at === index && offered.has(block.placeId) ? change(block) : block)),
    );

  const save = (): void => {
    const after = mergeAccesses(blocks);
    if (target.kind === 'new') {
      const address = email.trim();
      if (address === '') {
        emailRef.current?.focus();
        return;
      }
      // After a lost answer the list was read again: an invite already there is never sent twice.
      if (snapshot.invites.some((invite) => invite.email.toLowerCase() === address.toLowerCase())) {
        setFailure({ kind: 'already-invited', message: copy.panel.alreadyInvited });
        return;
      }
      void run('save', () => port.invite(address, after), copy.notices.inviteSent);
      return;
    }
    const changes = diffAccesses(accessesOf(target), after);
    if (changes.length === 0) {
      options.onClose();
      return;
    }
    void run(
      'save',
      () =>
        target.kind === 'person'
          ? port.saveAccesses(target.person.userId, changes)
          : port.saveInvite(target.invite.id, changes),
      copy.notices.saved,
    );
  };

  const inviteId = target.kind === 'invite' ? target.invite.id : null;
  return {
    blocks,
    locked,
    email,
    setEmail,
    emailRef,
    busy: writing !== null,
    writing,
    failure,
    complete: draftIsComplete(
      blocks,
      locked,
      target.kind === 'new' || diffAccesses(accessesOf(target), mergeAccesses(blocks)).length > 0,
    ),
    add: () => setBlocks((current) => [...current, ...freshBlock(options)]),
    move: (index, placeId) => update(index, (block) => moveBlock(block, placeId, snapshot.roles, tree)),
    toggle: (index, role, checked) => update(index, (block) => toggleRole(block, role, checked)),
    remove: (index) =>
      setBlocks((current) => current.filter((block, at) => at !== index || !offered.has(block.placeId))),
    save,
    resend: () => {
      if (inviteId !== null) void run('resend', () => port.resendInvite(inviteId), copy.notices.inviteResent);
    },
    cancelInvite: () => {
      if (inviteId !== null) void run('cancel-invite', () => port.cancelInvite(inviteId), copy.notices.inviteCancelled);
    },
  };
}
