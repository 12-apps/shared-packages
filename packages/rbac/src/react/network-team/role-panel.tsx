'use client';

import { useState, type JSX, type ReactNode } from 'react';

import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { Button } from '@12-apps/ui/form/Button';
import { RadioGroup } from '@12-apps/ui/form/RadioGroup';
import { Select } from '@12-apps/ui/form/Select';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { GovernanceCatalog } from '../../governance';
import type { PermissionRegistry } from '../../core/types';
import type { RbacLabels } from '../labels';
import { RoleForm, type RoleFormParts, type RoleFormValue } from '../role-form';

import { canEditRole, ROLE_LEVELS } from './roles-rules';
import type { NetworkRoleRecord, NetworkRolesViewer } from './roles-types';
import { useRoleDraft, type RoleDraft, type RoleDraftOptions } from './use-role-draft';

/**
 * The role's side panel (contract T-P2, C-P2 to C-P5, E-P1, E-P2, R-P5,
 * R-P6): the role form the store's Papéis screen uses, with who has the role
 * above the permissions.
 */

interface RolePanelProps extends RoleDraftOptions {
  viewer: NetworkRolesViewer;
  permissions: Pick<PermissionRegistry<string>, 'list' | 'kind'>;
  governance: Pick<GovernanceCatalog, 'ownerPermissions' | 'sodPairs'>;
  labels: RbacLabels;
  /** Ticked from the start in a new role: the host's "see orders". */
  defaultPermissions: readonly string[];
  onClose: () => void;
  /** A store's screen has no level to choose: it says this sentence instead. */
  note?: string;
}

function formValue(
  role: NetworkRoleRecord,
  catalog: readonly string[],
): RoleFormValue {
  const permissions = role.permissions === '*' ? [...catalog] : [...role.permissions];
  return { name: role.label, description: role.description, permissions };
}

/** A ready role says who has it (T-P2); the owner says it may do everything (R-P5). */
function ReadyRoleLine({ role, copy }: { role: NetworkRoleRecord; copy: RolePanelProps['copy'] }): JSX.Element {
  const { panel } = copy;
  let line = role.level === 'management' ? panel.systemManagement : panel.systemStores;
  if (role.owner) line = panel.ownerLine;
  return (
    <Text color="secondary" dataTestId="network-role-panel-line">
      {line}
    </Text>
  );
}

/** "Quem tem este papel" (C-P2), and "Qual loja" for a role of one store. */
function LevelChoice(props: RolePanelProps & { draft: RoleDraft }): JSX.Element {
  const { copy, draft, scope } = props;
  const { panel } = copy;
  return (
    <Stack gap={2}>
      {scope.atRoot && (
        <RadioGroup
          variant="cards"
          label={panel.levelTitle}
          value={draft.level}
          onChange={(_event, value) => {
            const level = ROLE_LEVELS.find((candidate) => candidate === value);
            if (level) draft.setLevel(level);
          }}
          options={(['stores', 'management', 'store'] as const).map((level) => ({
            value: level,
            label: panel.levels[level].label,
            description: panel.levels[level].hint,
            disabled: draft.busy,
            dataTestId: `network-role-level-${level}`,
          }))}
          dataTestId="network-role-level"
        />
      )}
      {draft.level === 'store' && (
        <Select
          label={panel.whichStore}
          value={draft.storeId ?? ''}
          disabled={draft.busy}
          options={scope.stores.map((store) => ({ value: store.id, label: store.name }))}
          onChange={(event) => draft.setStoreId(String(event.target.value))}
          dataTestId="network-role-store"
        />
      )}
    </Stack>
  );
}

/** What stands between the name and the permissions. */
function panelExtras(props: RolePanelProps & { draft: RoleDraft }, editable: boolean): ReactNode {
  const { role, copy, note } = props;
  if (note) {
    return (
      <Text color="secondary" dataTestId="network-role-panel-line">
        {note}
      </Text>
    );
  }
  if (role && (role.system || role.owner)) return <ReadyRoleLine role={role} copy={copy} />;
  if (!editable) {
    return role ? (
      <Text color="secondary" dataTestId="network-role-panel-line">
        {`${copy.panel.levelTitle}: ${copy.panel.levels[role.level].label}`}
      </Text>
    ) : null;
  }
  return <LevelChoice {...props} />;
}

/** "Excluir", only for a custom role nobody has (C-P5). */
function canDelete(role: NetworkRoleRecord | undefined, editable: boolean): boolean {
  return editable && role !== undefined && !role.system && role.holders.length === 0;
}

/** "Excluir" asks once, in the panel's footer. */
function DeleteConfirm(props: {
  copy: RolePanelProps['copy'];
  remove: () => Promise<void>;
  onClosed: () => void;
}): JSX.Element {
  const words = props.copy.panel.deleteConfirm;
  return (
    <InlineConfirm
      open
      title={words.title}
      description={words.body}
      confirmText={words.confirm}
      cancelText={words.cancel}
      onConfirm={async () => {
        await props.remove();
        props.onClosed();
      }}
      onCancel={props.onClosed}
      dataTestId="network-role-delete-confirm"
    />
  );
}

export function RolePanel(props: RolePanelProps): JSX.Element {
  const { role, copy, scope, viewer } = props;
  const draft = useRoleDraft(props);
  const [confirming, setConfirming] = useState(false);
  const editable = role === undefined || canEditRole(role, scope);

  // The in-use sentence sits by the "Salvar" it disables (E-P1), like a
  // server refusal, so a phone never shows the button off with the why scrolled away.
  const inUse = draft.stranded.length > 0 ? copy.panel.inUse(draft.stranded) : undefined;

  const frame = ({ body, footer }: RoleFormParts): ReactNode => (
    <>
      <DialogContent>{body}</DialogContent>
      <DialogActions>
        {confirming ? (
          <DeleteConfirm copy={copy} remove={draft.remove} onClosed={() => setConfirming(false)} />
        ) : (
          footer
        )}
      </DialogActions>
    </>
  );

  return (
    <Dialog
      open
      variant="side-panel"
      size="xs"
      title={role?.label ?? copy.panel.newTitle}
      closeLabel={copy.panel.close}
      onClose={props.onClose}
      dataTestId="network-role-panel"
    >
      <RoleForm
        permissions={props.permissions}
        governance={props.governance}
        labels={props.labels}
        copy={copy.form}
        initial={role ? formValue(role, props.permissions.list) : null}
        initialPermissions={props.defaultPermissions}
        template={role?.system}
        readOnly={!editable}
        busy={draft.busy}
        error={inUse ?? draft.error}
        namePlaceholder={copy.panel.namePlaceholder}
        nameRequiredError={copy.panel.nameRequired}
        nameError={draft.nameError}
        onNameChange={draft.clearNameError}
        grantable={viewer.permissions}
        blocked={inUse !== undefined}
        cancelable={false}
        footerStart={
          canDelete(role, editable) ? (
            <Button
              variant="text"
              color="danger"
              disabled={draft.busy}
              onClick={() => setConfirming(true)}
              dataTestId="network-role-delete"
            >
              {copy.panel.delete}
            </Button>
          ) : null
        }
        frame={frame}
        onSubmit={draft.save}
        onCancel={props.onClose}
      >
        {panelExtras({ ...props, draft }, editable)}
      </RoleForm>
    </Dialog>
  );
}
