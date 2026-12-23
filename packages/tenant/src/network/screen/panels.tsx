/**
 * The network's panels: a new group and the network's own name (a group's
 * edit is `edit-group-panel.tsx`). Each is the library's side panel (ADR
 * 0369: at the right edge from 900px, a bottom sheet below).
 */
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { useRef, useState, type JSX } from 'react';

import type { TenantNetworkTreePlace } from '../client-types';
import { findNode, parentChoices, type TenantNetworkNode } from './model';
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

export { EditGroupPanel, type EditGroupPanelProps } from './edit-group-panel';
export { refusalText, type TenantNetworkPanelResult } from './panel-parts';

export interface NewGroupPanelProps extends SharedPanelProps {
  readonly networks: readonly TenantNetworkNode[];
  readonly addressFor: (input: { readonly name: string; readonly parent: TenantNetworkTreePlace }) => string;
}

/** "New group": a name, where it sits, the hint, the verb (C-J1, T-J2). */
export function NewGroupPanel({ copy, client, onError, networks, addressFor, onClose, onDone }: NewGroupPanelProps): JSX.Element {
  const choices = networks.flatMap((network) => parentChoices(network));
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState(choices[0]?.id ?? '');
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
      const parent = networks.map((network) => findNode([network], parentId)).find(Boolean)?.place;
      if (!parent) return;
      const address = addressFor({ name: trimmed, parent });
      setRefusals({});
      let answer;
      try {
        answer = await client.writePlaces({
          rows: [{ kind: 'group', parentId: parent.id, name: trimmed, address }],
        });
      } catch (error) {
        onError(error, 'tenant-network.create-group');
        setRefusals({ panel: copy.refusals.lost });
        return;
      }
      if (!answer.ok) {
        setRefusals(sortRefusals(copy, answer, false));
        return;
      }
      const id = answer.data.results[0]?.id;
      if (id === undefined) {
        setRefusals({ panel: copy.refusals.failed });
        return;
      }
      onDone({
        kind: 'created',
        place: { id, parentId: parent.id, kind: 'group', name: trimmed, address, code: null, canManage: true },
      });
    });

  return (
    <PanelFrame
      copy={copy}
      title={copy.newGroup}
      testId="tenant-network-new-group"
      onClose={onClose}
      actions={
        <Button variant="solid" loading={busy} onClick={() => void submit()} dataTestId="tenant-network-create">
          {copy.create}
        </Button>
      }
    >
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
      <ParentField copy={copy} choices={choices} value={parentId} error={refusals.parent} onChange={setParentId} />
      <Text color="secondary">{copy.groupHint}</Text>
      <PanelRefusal text={refusals.panel} />
    </PanelFrame>
  );
}

export interface EditNetworkPanelProps extends SharedPanelProps {
  readonly network: TenantNetworkNode;
}

/** The network's own name (C-J9). */
export function EditNetworkPanel({ copy, client, onError, network, onClose, onDone }: EditNetworkPanelProps): JSX.Element {
  const place = network.place;
  const [name, setName] = useState(place.name);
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
      if (trimmed === place.name) {
        onClose();
        return;
      }
      setRefusals({});
      let answer;
      try {
        answer = await client.writePlaces({ rows: [{ id: place.id, name: trimmed }] });
      } catch (error) {
        onError(error, 'tenant-network.edit-network');
        setRefusals({ panel: copy.refusals.lost });
        return;
      }
      if (!answer.ok) {
        setRefusals(sortRefusals(copy, answer, false));
        return;
      }
      onDone({ kind: 'patched', id: place.id, patch: { name: trimmed } });
    });

  return (
    <PanelFrame
      copy={copy}
      title={place.name}
      testId="tenant-network-edit-network"
      onClose={onClose}
      actions={
        <Button variant="solid" loading={busy} onClick={() => void submit()} dataTestId="tenant-network-save">
          {copy.save}
        </Button>
      }
    >
      <NameField
        label={copy.networkName}
        value={name}
        error={refusals.name}
        onChange={(value) => {
          setName(value);
          if (refusals.name) setRefusals({ ...refusals, name: undefined });
        }}
        inputRef={nameRef}
      />
      <PanelRefusal text={refusals.panel} />
    </PanelFrame>
  );
}
