'use client';

import { useState } from 'react';

import { reportError } from './report-error';

import type { RoleFormValue } from '../role-form';

import type { NetworkRolesCopy } from './roles-copy';
import { strandedBy, type RoleScope } from './roles-rules';
import type {
  NetworkRoleRecord,
  NetworkRolesPort,
  NetworkRoleWriteResult,
} from './roles-types';
import type { PlaceTree } from './tree';
import type { NetworkRoleLevel } from './types';

/** The role panel's state and its two writes; the panel only draws it. */

export interface RoleDraftOptions {
  /** The role the panel is on; absent composes a new one. */
  role?: NetworkRoleRecord;
  tree: PlaceTree;
  scope: RoleScope;
  copy: NetworkRolesCopy;
  port: Omit<NetworkRolesPort, 'load'>;
  notify: (message: string) => void;
  /** A write went through: the tab reads again and closes the panel. */
  onDone: () => void;
  /** A write's answer was lost: it may have applied, so read again and stay. */
  onLost: () => void;
}

export interface RoleDraft {
  level: NetworkRoleLevel;
  setLevel: (level: NetworkRoleLevel) => void;
  storeId: string | undefined;
  setStoreId: (storeId: string) => void;
  /** Who would lose the role at the chosen level (E-P1); saving waits for none. */
  stranded: readonly string[];
  busy: boolean;
  /** A refusal of the name, shown on the field. */
  nameError: string | null;
  /** Any other refusal, or the lost answer's sentence. */
  error: string | null;
  clearNameError: () => void;
  save: (value: RoleFormValue) => void;
  remove: () => Promise<void>;
}

/** One write at a time, and what it says when it does not go through. */
function useWrite(options: RoleDraftOptions) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ message: string; field?: 'name' } | null>(null);
  const run = async (write: () => Promise<NetworkRoleWriteResult>, notice: string): Promise<void> => {
    setBusy(true);
    setFailure(null);
    try {
      const result = await write();
      if (result.ok) {
        options.notify(notice);
        options.onDone();
      } else {
        setFailure(result);
      }
    } catch (error) {
      setFailure({ message: options.copy.panel.lostAnswer });
      options.onLost();
      reportError(options.port.onError, error, 'network-role-write');
    } finally {
      setBusy(false);
    }
  };
  return { busy, failure, setFailure, run };
}

/** A refusal of the name goes on the field; any other sentence goes above the buttons. */
function sentences(failure: { message: string; field?: 'name' } | null): Pick<RoleDraft, 'nameError' | 'error'> {
  if (failure === null) return { nameError: null, error: null };
  if (failure.field === 'name') return { nameError: failure.message, error: null };
  return { nameError: null, error: failure.message };
}

/**
 * Where the panel starts: the role's level and store, or the widest the viewer
 * may choose. Below the root there is no level to choose: a store writes only
 * its own level, so a role it owns at another level (an every-store role it
 * made) is saved at that one (FUT-8315 R3-code F1; the server refuses any other).
 */
function startLevel({ role, scope }: RoleDraftOptions): { level: NetworkRoleLevel; storeId: string | undefined } {
  return {
    level: scope.atRoot ? (role?.level ?? 'stores') : 'store',
    storeId: role?.storeId ?? scope.stores[0]?.id,
  };
}

export function useRoleDraft(options: RoleDraftOptions): RoleDraft {
  const { role, tree, copy, port } = options;
  const start = startLevel(options);
  const [level, setLevel] = useState<NetworkRoleLevel>(start.level);
  const [storeId, setStoreId] = useState(start.storeId);
  const { busy, failure, setFailure, run } = useWrite(options);
  const at = level === 'store' ? storeId : undefined;
  return {
    level,
    setLevel,
    storeId,
    setStoreId,
    stranded: role ? strandedBy(role, level, at, tree) : [],
    busy,
    ...sentences(failure),
    clearNameError: () => setFailure((current) => (current?.field === 'name' ? null : current)),
    save: (value) => {
      const input = { ...value, level, storeId: at };
      if (role) void run(() => port.saveRole(role.id, input), copy.notices.saved);
      else void run(() => port.createRole(input), copy.notices.created);
    },
    remove: async () => {
      if (role) await run(() => port.deleteRole(role.id), copy.notices.deleted);
    },
  };
}
