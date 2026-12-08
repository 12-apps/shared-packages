import { useState, type JSX, type ReactNode } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { Input } from '@12-apps/ui/form/Input';
import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import type { Theme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';

import type { GovernanceCatalog } from '../governance';
import type { PermissionRegistry } from '../core/types';

import type { RoleFormCopy } from './copy';
import { groupPermissions, sodCounterpart, type RbacLabels } from './labels';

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

type FormPermissions = Pick<PermissionRegistry<string>, 'list' | 'kind'>;
type FormGovernance = Pick<GovernanceCatalog, 'ownerPermissions' | 'sodPairs'>;

export interface RoleFormProps {
  permissions: FormPermissions;
  governance: FormGovernance;
  labels: RbacLabels;
  copy: RoleFormCopy;
  /** The role being edited, or null to compose a new one. */
  initial: RoleFormValue | null;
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

/**
 * The conflict-free set a domain's "select all" grants: every permission
 * except owner-markers, and — for an SoD pair — only one side, respecting the
 * current selection, so bulk-selecting can never compose a set the server
 * would reject.
 */
function selectableTargets(
  permissions: string[],
  selected: ReadonlySet<string>,
  ownerMarkers: ReadonlySet<string>,
  governance: FormGovernance,
  sodExempt: boolean,
): string[] {
  const target: string[] = [];
  for (const permission of permissions) {
    if (ownerMarkers.has(permission)) continue;
    if (!sodExempt) {
      const counterpart = sodCounterpart(governance, permission);
      if (
        counterpart !== undefined &&
        (selected.has(counterpart) || target.includes(counterpart))
      ) {
        continue;
      }
    }
    target.push(permission);
  }
  return target;
}

interface PermissionGroupProps {
  domain: string;
  domainPermissions: string[];
  permissions: FormPermissions;
  governance: FormGovernance;
  labels: RbacLabels;
  copy: RoleFormCopy;
  selected: ReadonlySet<string>;
  ownerMarkers: ReadonlySet<string>;
  template: boolean;
  busy: boolean;
  onToggle: (permission: string, next: boolean) => void;
  onToggleMany: (list: string[], next: boolean) => void;
}

/** A domain's permission checkboxes under a group-level "select all" toggle. */
function PermissionGroup(props: PermissionGroupProps): JSX.Element {
  const { domain, domainPermissions, selected, ownerMarkers, template, busy } = props;
  const target = selectableTargets(
    domainPermissions,
    selected,
    ownerMarkers,
    props.governance,
    template,
  );
  const chosen = target.filter((permission) => selected.has(permission));
  const allChosen = target.length > 0 && chosen.length === target.length;
  const someChosen = chosen.length > 0 && !allChosen;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Checkbox
        label={props.labels.domainLabel(domain)}
        checked={allChosen}
        indeterminate={someChosen}
        disabled={busy || target.length === 0}
        data-testid={`perm-group-${domain}`}
        onChange={(_event, next) => props.onToggleMany(target, next)}
      />
      <Stack sx={{ pl: 3 }}>
        {domainPermissions.map((permission) => (
          <PermissionRow key={permission} permission={permission} {...props} />
        ))}
      </Stack>
    </Box>
  );
}

/** One permission checkbox with its class/instance badge. */
function PermissionRow(
  props: PermissionGroupProps & { permission: string },
): JSX.Element {
  const { permission, selected, ownerMarkers, template, busy } = props;
  const counterpart = template ? undefined : sodCounterpart(props.governance, permission);
  const sodBlocked =
    counterpart !== undefined && selected.has(counterpart) && !selected.has(permission);
  const ownerBlocked =
    ownerMarkers.has(permission) && !selected.has(permission) && !template;
  const kind = props.permissions.kind(permission);
  return (
    <Checkbox
      label={`${props.labels.permissionActionLabel(permission)} · ${props.copy.kinds[kind]}`}
      checked={selected.has(permission)}
      disabled={busy || sodBlocked || ownerBlocked}
      data-testid={`perm-${permission}`}
      onChange={(_event, next) => props.onToggle(permission, next)}
    />
  );
}

/** The composed-set state and its two toggles, shared by group and row. */
function useSelection(initial: readonly string[]): {
  selected: Set<string>;
  toggle: (permission: string, next: boolean) => void;
  toggleMany: (list: string[], next: boolean) => void;
} {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial));
  const apply = (list: readonly string[], next: boolean): void => {
    setSelected((prev) => {
      const set = new Set(prev);
      for (const permission of list) {
        if (next) set.add(permission);
        else set.delete(permission);
      }
      return set;
    });
  };
  return {
    selected,
    toggle: (permission, next) => apply([permission], next),
    toggleMany: apply,
  };
}

/** The name + description fields. */
function RoleFormFields(props: {
  name: string;
  description: string;
  copy: RoleFormCopy;
  busy: boolean;
  template: boolean;
  onName: (value: string) => void;
  onDescription: (value: string) => void;
}): JSX.Element {
  return (
    <>
      <Input
        fullWidth
        placeholder={props.copy.nameLabel}
        aria-label={props.copy.nameLabel}
        value={props.name}
        disabled={props.busy || props.template}
        data-testid="role-name"
        onChange={(event) => props.onName(event.target.value)}
      />
      <Input
        fullWidth
        placeholder={props.copy.descriptionPlaceholder}
        aria-label={props.copy.descriptionLabel}
        value={props.description}
        disabled={props.busy}
        data-testid="role-description"
        onChange={(event) => props.onDescription(event.target.value)}
      />
    </>
  );
}

/** The cancel / submit row — or, read-only, just the way out. */
function RoleFormFooter(props: {
  copy: RoleFormCopy;
  editing: boolean;
  busy: boolean;
  submittable: boolean;
  readOnly: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}): JSX.Element {
  // No disabled Save beside it: an affordance that can never become usable
  // reads as something the reader is failing to satisfy, rather than as
  // something that was never theirs to do.
  if (props.readOnly) {
    return (
      <Stack direction="row" spacing={1} justifyContent="flex-end">
        <Button variant="text" onClick={props.onCancel} dataTestId="role-cancel">
          {props.copy.cancelAction}
        </Button>
      </Stack>
    );
  }
  return (
    <Stack direction="row" spacing={1} justifyContent="flex-end">
      <Button variant="text" onClick={props.onCancel} disabled={props.busy} dataTestId="role-cancel">
        {props.copy.cancelAction}
      </Button>
      <Button onClick={props.onSubmit} disabled={!props.submittable} dataTestId="role-submit">
        {props.editing ? props.copy.saveAction : props.copy.createAction}
      </Button>
    </Stack>
  );
}

/** The starting field values — empty for a fresh composition. */
function formDefaults(initial: RoleFormValue | null): RoleFormValue {
  return {
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    permissions: initial?.permissions ?? [],
  };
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
  Standalone, the list scrolls inside a fixed cap (45 spacing units) so the
  footer under it stays near. Inside a frame the cap is dropped: a capped
  list in a scrolling dialog is two nested scrollers, and on a short screen
  the dialog scrolls them both away (FUT-6432).
*/
const CAPPED_LIST_SX = {
  maxHeight: (theme: Theme) => theme.spacing(45),
  overflowY: 'auto',
  pr: 1,
} as const;

/** The save's refusal, above the buttons, or nothing. */
function SaveError({ error }: { error: string | null }): JSX.Element | null {
  return error ? <Alert variant="danger" description={error} data-testid="role-form-error" /> : null;
}

/** The parts stacked one under the other, as a form outside a dialog reads. */
function stackedFrame({ body, footer }: RoleFormParts): JSX.Element {
  return (
    <Stack spacing={2}>
      {body}
      {footer}
    </Stack>
  );
}

export function RoleForm(props: RoleFormProps): JSX.Element {
  const { copy, initial, template = false, busy, error, readOnly = false } = props;
  // Folded into `busy` on the way down: "in flight" and "not yours to change"
  // disable the same controls, and the two never overlap — a read-only form
  // sends nothing, so it is never in flight.
  const locked = busy || readOnly;
  const defaults = formDefaults(initial);
  const [name, setName] = useState(defaults.name);
  const [description, setDescription] = useState(defaults.description ?? '');
  const { selected, toggle, toggleMany } = useSelection(defaults.permissions);
  const ownerMarkers = new Set<string>(props.governance.ownerPermissions ?? []);

  const body = (
    <Stack spacing={2} data-testid="role-form">
      <RoleFormFields
        name={name}
        description={description}
        copy={copy}
        busy={locked}
        template={template}
        onName={setName}
        onDescription={setDescription}
      />
      <Text variant="heading" size="xs" as="p">
        {copy.selectionCount(selected.size)}
      </Text>
      <Box data-testid="role-permission-list" sx={props.frame ? undefined : CAPPED_LIST_SX}>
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
            onToggle={toggle}
            onToggleMany={toggleMany}
          />
        ))}
      </Box>
    </Stack>
  );
  const footer = (
    <Stack spacing={2} flex={1} data-testid="role-form-footer">
      <SaveError error={error} />
      <RoleFormFooter
        copy={copy}
        editing={initial !== null}
        busy={busy}
        readOnly={readOnly}
        submittable={name.trim().length > 0 && selected.size > 0 && !busy}
        onSubmit={() => props.onSubmit(toValue(name, description, selected))}
        onCancel={props.onCancel}
      />
    </Stack>
  );
  return <>{(props.frame ?? stackedFrame)({ body, footer })}</>;
}
