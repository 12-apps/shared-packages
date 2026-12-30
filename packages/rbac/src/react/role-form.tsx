import { useState, type JSX, type ReactNode } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { RoleFormCopy } from './copy';
import { groupPermissions, type RbacLabels } from './labels';
import { RoleFormFields, RoleFormFooter } from './role-form-parts';
import {
  PermissionGroup,
  useSelection,
  type FormGovernance,
  type FormPermissions,
  type Grantable,
} from './role-form-permissions';

/**
 * The role compose/edit form (12-13) — ported from the origin host's
 * `apps/admin/src/pages/roles/role-form.tsx`. Owner-marker permissions are
 * never composable; a separation-of-duties pair disables its counterpart —
 * except for a curated TEMPLATE override, whose duty pairs are intrinsic to
 * the vetted catalog (governance skips the composition guards there too).
 * Every sentence comes from the host's {@link RoleFormCopy}.
 */

export interface RoleFormValue {
  name: string;
  description: string | null;
  permissions: string[];
}

export interface RoleFormProps {
  permissions: FormPermissions;
  governance: FormGovernance;
  labels: RbacLabels;
  copy: RoleFormCopy;
  /** The role being edited, or null to compose a new one. */
  initial: RoleFormValue | null;
  /** Ticked from the start when composing a new role. */
  initialPermissions?: readonly string[];
  /** Template-override mode: the name is fixed and SoD pairs stay enabled. */
  template?: boolean;
  busy: boolean;
  error: string | null;
  /**
   * Render the role as a DOCUMENT rather than a form: every control disabled,
   * and the footer offering only the way out.
   *
   * The grid one level up shows a permission COUNT, so this form is the only
   * place the package ever states what a role actually carries. A host whose
   * roles are code-defined can answer "what may this role do" no other way,
   * and `onSubmit` is unreachable here — nothing to save.
   */
  readOnly?: boolean;
  /**
   * Where the two parts go. Absent, the form stacks them itself and the
   * permission list keeps its own capped scroller. A dialog passes a frame
   * that puts the body in its scrolling content and the footer in its pinned
   * actions, so Cancelar and Salvar stay on screen however long the list is.
   * The body is then laid out uncapped: the frame's scroller is the only one.
   */
  frame?: (parts: RoleFormParts) => ReactNode;
  /**
   * A shown name label with this placeholder under it, instead of the
   * placeholder-only field.
   */
  namePlaceholder?: string;
  /**
   * Submitting with no name marks and focuses the field with this sentence and
   * sends nothing; the button then does not wait for a name.
   */
  nameRequiredError?: string;
  /** A refusal that belongs to the name (it is taken): on the field, focused. */
  nameError?: string | null;
  /** The name changed, so a refusal about the old one no longer holds. */
  onNameChange?: () => void;
  /** Between the fields and the permissions: what else the host asks or says. */
  children?: ReactNode;
  /**
   * The permissions the reader holds. One they lack cannot be ticked, though a
   * role that already carries it can be rid of it. Absent, every one is offered.
   */
  grantable?: Grantable;
  /** Holds the submit for a reason the form cannot see; say it in `children`. */
  blocked?: boolean;
  /** At the footer's left: an act on the role itself, such as deleting it. */
  footerStart?: ReactNode;
  /** False drops the cancel button of an editable form, where the frame already closes. */
  cancelable?: boolean;
  onSubmit(value: RoleFormValue): void;
  onCancel(): void;
}

/** The form split for {@link RoleFormProps.frame}. */
export interface RoleFormParts {
  /** The fields, the selection count and the permission list. */
  body: ReactNode;
  /** The save error, if any, and the cancel / submit row. */
  footer: ReactNode;
}

/** The starting field values — empty for a fresh composition. */
function formDefaults(
  initial: RoleFormValue | null,
  initialPermissions: readonly string[] = [],
): RoleFormValue {
  return {
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    permissions: initial?.permissions ?? [...initialPermissions],
  };
}

/**
 * A role needs a permission; it needs a name too, unless the host has a
 * sentence to say so on the field, in which case the button asks and marks it.
 */
function canSubmit(props: RoleFormProps, name: string, selected: ReadonlySet<string>): boolean {
  const named = name.trim().length > 0 || props.nameRequiredError !== undefined;
  return named && selected.size > 0 && !props.busy && props.blocked !== true;
}

/** The submitted payload: trimmed name, empty description folded to null. */
function toValue(name: string, description: string, selected: ReadonlySet<string>): RoleFormValue {
  const trimmedDescription = description.trim();
  return {
    name: name.trim(),
    description: trimmedDescription === '' ? null : trimmedDescription,
    permissions: [...selected],
  };
}

/*
  Standalone, the list scrolls inside a fixed cap (360px, the 45 spacing
  units it had on MUI) so the footer under it stays near. Inside a frame the cap is dropped: a capped
  list in a scrolling dialog is two nested scrollers, and on a short screen
  the dialog scrolls them both away (FUT-6432).
*/
const CAPPED_LIST = { maxHeight: 360, scroll: true, pr: 1 } as const;

/** The save's refusal, above the buttons, or nothing. */
function SaveError({ error }: { error: string | null }): JSX.Element | null {
  return error ? <Alert variant="danger" description={error} data-testid="role-form-error" /> : null;
}

/** The parts stacked one under the other, as a form outside a dialog reads. */
function stackedFrame({ body, footer }: RoleFormParts): JSX.Element {
  return (
    <Stack gap={2}>
      {body}
      {footer}
    </Stack>
  );
}

/**
 * The name and the two refusals it can carry: the host's (taken) and, when the
 * host gave a sentence for it, "no name" on a submit.
 */
function useRoleName(props: RoleFormProps): {
  name: string;
  setName: (value: string) => void;
  error: string | null;
  /** Whether a submit may go: false leaves the field marked and focused. */
  check: () => boolean;
} {
  const [name, setName] = useState(props.initial?.name ?? '');
  const [missing, setMissing] = useState<string | null>(null);
  return {
    name,
    setName: (value) => {
      setName(value);
      setMissing(null);
      props.onNameChange?.();
    },
    error: props.nameError ?? missing,
    check: () => {
      if (name.trim().length > 0 || props.nameRequiredError === undefined) return true;
      setMissing(props.nameRequiredError);
      return false;
    },
  };
}

export function RoleForm(props: RoleFormProps): JSX.Element {
  const { copy, initial, template = false, busy, error, readOnly = false } = props;
  // Folded into `busy` on the way down: "in flight" and "not yours to change"
  // disable the same controls, and the two never overlap — a read-only form
  // sends nothing, so it is never in flight.
  const locked = busy || readOnly;
  const defaults = formDefaults(initial, props.initialPermissions);
  const { name, setName, error: nameError, check } = useRoleName(props);
  const grantable = props.grantable ?? '*';
  const [description, setDescription] = useState(defaults.description ?? '');
  const { selected, toggle, toggleMany } = useSelection(defaults.permissions);
  const ownerMarkers = new Set<string>(props.governance.ownerPermissions ?? []);

  const body = (
    <Stack gap={2} dataTestId="role-form">
      <RoleFormFields
        name={name}
        description={description}
        copy={copy}
        busy={locked}
        template={template}
        namePlaceholder={props.namePlaceholder}
        nameError={nameError}
        onName={setName}
        onDescription={setDescription}
      />
      {props.children}
      <Text variant="heading" size="xs">
        {copy.selectionCount(selected.size)}
      </Text>
      <Box dataTestId="role-permission-list" {...(props.frame ? {} : CAPPED_LIST)}>
        {groupPermissions(props.permissions).map(({ domain, permissions }) => (
          <PermissionGroup
            key={domain}
            domain={domain}
            domainPermissions={permissions}
            permissions={props.permissions}
            governance={props.governance}
            labels={props.labels}
            copy={copy}
            selected={selected}
            ownerMarkers={ownerMarkers}
            template={template}
            busy={locked}
            grantable={grantable}
            onToggle={toggle}
            onToggleMany={toggleMany}
          />
        ))}
      </Box>
    </Stack>
  );
  const footer = (
    <Stack gap={2} flex={1} dataTestId="role-form-footer">
      <SaveError error={error} />
      <RoleFormFooter
        copy={copy}
        editing={initial !== null}
        busy={busy}
        refused={error !== null && nameError === null}
        readOnly={readOnly}
        submittable={canSubmit(props, name, selected)}
        start={props.footerStart}
        cancelable={props.cancelable !== false}
        onSubmit={() => {
          if (!check()) return false;
          props.onSubmit(toValue(name, description, selected));
          return true;
        }}
        onCancel={props.onCancel}
      />
    </Stack>
  );
  return <>{(props.frame ?? stackedFrame)({ body, footer })}</>;
}
