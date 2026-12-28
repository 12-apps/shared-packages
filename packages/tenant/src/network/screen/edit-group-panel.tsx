/**
 * A group's edit (C-J5): its name, where it sits (never itself nor anything
 * in it), the move hint, then why it cannot be deleted or the delete. Every
 * delete asks first, as a dangerous act (owner, FUT-8198 2026-12-22): it
 * takes the empty groups inside with it, and it cannot be undone. The
 * confirmation stays inside the panel (its decision 5) as the library's
 * in-place confirmation (ADR 0150).
 */
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { Button } from '@12-apps/ui/form/Button';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useRef, useState, type JSX } from 'react';

import { moveChoices, type TenantNetworkNode } from './model';
import {
  NameField,
  PanelFrame,
  PanelRefusal,
  ParentField,
  sortRefusals,
  useOneAtATime,
  type Refusals,
  type SharedPanelProps,
} from './panel-parts';
import { refusalText } from './refusal-text';

interface EditGroupPanelProps extends SharedPanelProps {
  /** The top the group is in: its network, or the group a grant starts at. */
  readonly network: TenantNetworkNode;
  readonly group: TenantNetworkNode;
}

type DeleteGroupProps = Pick<EditGroupPanelProps, 'copy' | 'client' | 'onError' | 'group' | 'onDone'>;

/** Why the group cannot go, or the delete with its confirmation. */
function DeleteGroup({ copy, client, onError, group, onDone }: DeleteGroupProps): JSX.Element {
  const place = group.place;
  const [confirming, setConfirming] = useState(false);
  const deleteRef = useRef<HTMLButtonElement | null>(null);

  if (group.units > 0) return <Text dataTestId="tenant-network-delete-blocked">{copy.deleteBlocked}</Text>;

  const remove = async (): Promise<void> => {
    let answer;
    try {
      answer = await client.deletePlace(place.id, { confirm: true });
    } catch (error) {
      onError(error, 'tenant-network.delete-group');
      throw new Error(copy.refusals.lost, { cause: error });
    }
    if (!answer.ok) throw new Error(refusalText(copy, answer));
    onDone({ kind: 'deleted', ids: answer.data.deleted, parentId: place.parentId });
  };

  return (
    <>
      {confirming ? null : (
        <Stack direction="row">
          <Button
            ref={deleteRef}
            variant="outline"
            color="danger"
            onClick={() => setConfirming(true)}
            dataTestId="tenant-network-delete"
          >
            {copy.deleteGroup}
          </Button>
        </Stack>
      )}
      <InlineConfirm
        open={confirming}
        title={copy.deleteQuestion(place.name)}
        description={copy.deleteBody(place.name, group.groups)}
        irreversibleNote={copy.deleteIrreversible}
        confirmText={copy.deleteConfirm}
        cancelText={copy.deleteCancel}
        onConfirm={remove}
        onCancel={() => setConfirming(false)}
        errorText={copy.refusals.failed}
        returnFocusTo={() => deleteRef.current}
        dataTestId="tenant-network-delete-confirm"
      />
    </>
  );
}

export function EditGroupPanel(props: EditGroupPanelProps): JSX.Element {
  const { copy, client, onError, network, group, onClose, onDone } = props;
  const place = group.place;
  // No move for a top group: its parent is not in the tree (`moveChoices`).
  const choices = moveChoices(network, place.id);
  const startParent = place.parentId ?? '';
  const [name, setName] = useState(place.name);
  const [parentId, setParentId] = useState(startParent);
  const [refusals, setRefusals] = useState<Refusals>({});
  const [busy, once] = useOneAtATime();
  const nameRef = useRef<HTMLInputElement | null>(null);

  const submit = (): Promise<void> =>
    once(async () => {
      const trimmed = name.trim();
      if (trimmed === '') {
        setRefusals({ name: copy.nameRequired });
        nameRef.current?.focus();
        return;
      }
      const patch: { name?: string; parentId?: string } = {};
      if (trimmed !== place.name) patch.name = trimmed;
      if (parentId !== startParent) patch.parentId = parentId;
      if (patch.name === undefined && patch.parentId === undefined) return onClose();
      setRefusals({});
      let answer;
      try {
        answer = await client.writePlaces({ rows: [{ id: place.id, ...patch }] });
      } catch (error) {
        onError(error, 'tenant-network.edit-group');
        setRefusals({ panel: copy.refusals.lost });
        return;
      }
      if (answer.ok) onDone({ kind: 'patched', id: place.id, patch });
      else setRefusals(sortRefusals(copy, answer, patch.parentId !== undefined));
    });

  return (
    <PanelFrame
      copy={copy}
      title={place.name}
      testId="tenant-network-edit-group"
      onClose={onClose}
      actions={
        <Button variant="solid" loading={busy} onClick={() => void submit()} dataTestId="tenant-network-save">
          {copy.save}
        </Button>
      }
    >
      <Text color="secondary">{copy.unitCount(group.units)}</Text>
      <NameField
        label={copy.name}
        value={name}
        error={refusals.name}
        onChange={(value) => {
          setName(value);
          if (refusals.name) setRefusals({ ...refusals, name: undefined });
        }}
        inputRef={nameRef}
      />
      {choices ? (
        <>
          <ParentField
            copy={copy}
            choices={choices}
            value={parentId}
            error={refusals.parent}
            onChange={(value) => {
              setParentId(value);
              if (refusals.parent) setRefusals({ ...refusals, parent: undefined });
            }}
          />
          <Text color="secondary">{copy.moveHint}</Text>
        </>
      ) : null}
      <PanelRefusal text={refusals.panel} />
      <DeleteGroup copy={copy} client={client} onError={onError} group={group} onDone={onDone} />
    </PanelFrame>
  );
}
