/**
 * A store's edit (C-J8): its code, the number the network knows it by, and
 * where it sits, with what a move does to who sees it (E-J3). A move refused
 * because the new place already holds a store with its address is named at
 * "where it sits", not at a field the panel does not show.
 */
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type JSX } from 'react';

import type { TenantNetworkStoresConfig } from '../react';
import { moveChoices, type TenantNetworkNode } from './model';
import { PanelFrame, PanelRefusal, ParentField, useOneAtATime, type SharedPanelProps } from './panel-parts';
import { StoreTextField, storeRefusals, useStoreRefusals } from './store-parts';

interface EditStorePanelProps extends SharedPanelProps {
  /** The top the store is in: its network, or the group a grant starts at. */
  readonly network: TenantNetworkNode;
  readonly store: TenantNetworkNode;
  readonly stores: TenantNetworkStoresConfig;
}

export function EditStorePanel(props: EditStorePanelProps): JSX.Element {
  const { copy, client, onError, network, store, stores, onClose, onDone } = props;
  const storeCopy = stores.copy;
  const place = store.place;
  const choices = moveChoices(network, place.id);
  const startParent = place.parentId ?? '';
  const startCode = place.code ?? '';
  const [code, setCode] = useState(startCode);
  const [parentId, setParentId] = useState(startParent);
  const [busy, once] = useOneAtATime();
  const { refusals, refs, refuse, clear } = useStoreRefusals();

  const submit = (): Promise<void> =>
    once(async () => {
      const trimmed = code.trim();
      const patch: { code?: string | null; parentId?: string } = {};
      if (trimmed !== startCode) patch.code = trimmed === '' ? null : trimmed;
      if (parentId !== startParent) patch.parentId = parentId;
      if (patch.code === undefined && patch.parentId === undefined) return onClose();
      refuse({});
      let answer;
      try {
        answer = await client.writePlaces({ rows: [{ id: place.id, ...patch }] });
      } catch (error) {
        onError(error, 'tenant-network.edit-store');
        return refuse({ panel: copy.refusals.lost });
      }
      if (answer.ok) return onDone({ kind: 'patched', id: place.id, patch });
      refuse(storeRefusals(copy, storeCopy, answer, { moved: patch.parentId !== undefined, codeChanged: patch.code !== undefined }));
    });

  return (
    <PanelFrame
      copy={copy}
      title={place.name}
      testId="tenant-network-edit-store"
      onClose={onClose}
      actions={
        <Button variant="solid" loading={busy} onClick={() => void submit()} dataTestId="tenant-network-save">
          {copy.save}
        </Button>
      }
    >
      <Text color="secondary" wrapAnywhere>
        {storeCopy.addressPrefix}
        {place.address}
      </Text>
      <StoreTextField
        label={storeCopy.code}
        placeholder={storeCopy.codePlaceholder}
        hint={storeCopy.codeHint}
        value={code}
        error={refusals.code}
        onChange={(value) => {
          setCode(value);
          clear('code');
        }}
        inputRef={refs.code}
        testId="tenant-network-panel-code"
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
              clear('parent');
            }}
          />
          <Text color="secondary">{storeCopy.storeMoveHint}</Text>
        </>
      ) : null}
      <PanelRefusal text={refusals.panel} />
    </PanelFrame>
  );
}
