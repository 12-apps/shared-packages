import { useMemo, useState, type JSX, type ReactNode } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Dialog, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Button } from '@12-apps/ui/form/Button';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { RbacApiClient, TeamMemberWire } from './api';
import type { TeamRoleDialogCopy } from './copy';
import type { RbacLabels } from './labels';
import { RefusalAlert, useFocusAfterRefusal } from './refusal-alert';
import type { RefusalAction } from './team-screen-parts';
import type { RbacRefusal } from './transport';

/**
 * The role-edit popup (12-13): one checklist over EVERY role the tenant can
 * assign, system and custom alike.
 *
 * Person × role × tenant is a plain N×M×J relation. A member may hold any
 * number of roles — every system role at once, if that is what the store
 * decides — and nothing here ranks one of them as a "base". The save is a pure
 * grant/revoke diff over the per-role endpoints, so there is no new server
 * surface for it. Every sentence comes from the host's {@link TeamRoleDialogCopy}.
 */

export interface MemberWithRoles extends TeamMemberWire {
  customRoles: string[];
  /** Every role held — the set the editor opens on and diffs against. */
  roles: string[];
}

function refusalOf({ error, status, body }: RbacRefusal): RbacRefusal {
  return { error, status, body };
}

/**
 * Apply a selection as a pure diff over the per-role endpoints.
 *
 * Grants run BEFORE revokes: a member moving from one set to another is never
 * left, even for one request, holding fewer roles than either end state — which
 * is what keeps an owner-protection rule on the server from seeing a transient
 * member with no owner role.
 *
 * Answers the first refusal whole, status and body included, so the dialog can
 * offer the host's way out of it; null when every write went through.
 */
export async function applyRoleSet(
  api: RbacApiClient,
  member: MemberWithRoles,
  roleNames: readonly string[],
): Promise<RbacRefusal | null> {
  const toAdd = roleNames.filter((role) => !member.roles.includes(role));
  const toRemove = member.roles.filter((role) => !roleNames.includes(role));
  for (const role of toAdd) {
    const result = await api.grantMemberRole(member.userId, role);
    if (!result.ok) return refusalOf(result);
  }
  for (const role of toRemove) {
    const result = await api.revokeMemberRole(member.userId, role);
    if (!result.ok) return refusalOf(result);
  }
  return null;
}

/**
 * Whether a selection is savable.
 *
 * Any non-empty set is — one role, two, or all of them. Clearing the last role
 * would leave a person with no access at all, which is a REMOVAL rather than a
 * role edit, and the roster has its own affordance for that. Roles the editor
 * does not offer (an owner role, which only its own flow grants) still count:
 * they are held, and the save leaves them exactly as they are.
 */
function isSelectionValid(selected: ReadonlySet<string>, kept: readonly string[]): boolean {
  return selected.size > 0 || kept.length > 0;
}

interface RoleEditBodyProps {
  member: MemberWithRoles;
  systemRoles: readonly string[];
  availableCustomRoles: readonly string[];
  labels: RbacLabels;
  copy: TeamRoleDialogCopy;
  busy: boolean;
  /** Why the last save was refused, or null. Shown here: a page banner sits behind the modal. */
  refusal: RbacRefusal | null;
  refusalTitle: string;
  refusalAction?: RefusalAction;
  /** Said above the roles: where the access counts. */
  note?: ReactNode;
  onClose: () => void;
  onSave: (roleNames: string[]) => void;
}

/**
 * The editor's selection over the roles it OFFERS.
 *
 * Only what this editor offers is toggled here. Everything else the member
 * holds — an owner role, a name the host keeps out of the roster — is `kept`
 * and carried through the save untouched rather than silently revoked.
 */
function useRoleSelection(
  held: readonly string[],
  systemRoles: readonly string[],
  availableCustomRoles: readonly string[],
): {
  selected: ReadonlySet<string>;
  kept: readonly string[];
  valid: boolean;
  toggle: (name: string, checked: boolean) => void;
} {
  const offered = useMemo(
    () => new Set([...systemRoles, ...availableCustomRoles]),
    [systemRoles, availableCustomRoles],
  );
  const kept = useMemo(() => held.filter((name) => !offered.has(name)), [held, offered]);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(held.filter((name) => offered.has(name))),
  );
  const valid = useMemo(() => isSelectionValid(selected, kept), [selected, kept]);
  const toggle = (name: string, checked: boolean): void => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(name);
      else next.delete(name);
      return next;
    });
  };
  return { selected, kept, valid, toggle };
}

/** The editor body — owns the selection state; mounts fresh per member. */
function RoleEditBody(props: RoleEditBodyProps): JSX.Element {
  const { member, systemRoles, availableCustomRoles, labels, copy, busy, refusal } = props;
  const { selected, kept, valid, toggle } = useRoleSelection(
    member.roles,
    systemRoles,
    availableCustomRoles,
  );
  const { button, sent } = useFocusAfterRefusal(busy, refusal !== null);

  const group = (
    title: string,
    names: readonly string[],
    labelFor: (name: string) => string,
  ): JSX.Element => (
    <Stack>
      <Text variant="caption" color="secondary">
        {title}
      </Text>
      <Stack>
        {names.map((name) => (
          <Checkbox
            key={name}
            label={labelFor(name)}
            checked={selected.has(name)}
            disabled={busy}
            data-testid={`role-opt-${name}`}
            onChange={(_event, checked) => toggle(name, checked)}
          />
        ))}
      </Stack>
    </Stack>
  );

  return (
    <DialogContent>
      {refusal && (
        <RefusalAlert
          title={props.refusalTitle}
          refusal={refusal}
          action={props.refusalAction}
          testId="role-edit-error"
        />
      )}
      {props.note}
      <Stack gap={2}>
        {group(copy.systemGroupTitle, systemRoles, labels.roleLabel)}
        {availableCustomRoles.length > 0 &&
          group(copy.customGroupTitle, availableCustomRoles, (name) => name)}
        {!valid && (
          <Alert
            variant="warning"
            description={copy.atLeastOneRole}
            data-testid="role-edit-invalid"
          />
        )}
        <Stack direction="row" gap={1} justify="end">
          <Button variant="text" onClick={props.onClose} disabled={busy}>
            {copy.cancelAction}
          </Button>
          <Button
            ref={button}
            onClick={() => {
              sent();
              props.onSave([...kept, ...selected]);
            }}
            disabled={!valid || busy}
            dataTestId="role-edit-save"
          >
            {copy.saveAction}
          </Button>
        </Stack>
      </Stack>
    </DialogContent>
  );
}

interface RoleEditDialogProps extends Omit<RoleEditBodyProps, 'member'> {
  /** The member being edited, or null when the dialog is closed. */
  member: MemberWithRoles | null;
  /** The close button's name. */
  closeLabel?: string;
}

export function RoleEditDialog(props: RoleEditDialogProps): JSX.Element {
  const { member, copy, onClose } = props;
  return (
    <Dialog
      open={member !== null}
      onClose={onClose}
      title={member ? copy.title(member.name ?? member.email) : copy.fallbackTitle}
      size="sm"
      showCloseButton
      closeLabel={props.closeLabel}
      dataTestId="role-edit-dialog"
    >
      {member && <RoleEditBody {...props} member={member} />}
    </Dialog>
  );
}
