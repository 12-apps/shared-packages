/**
 * "Adicionar loja" (C-J3, C-J8, E-J2, T-J3): the store's name, its address
 * (proposed from the name until the person types one, then theirs, made a
 * valid address as they type, and checked live), where it sits, and the
 * optional e-mail of who looks after it. The e-mail rides in the create row
 * to the host's after-create hook; the package sends nothing to anyone.
 */
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { useRef, useState, type JSX } from 'react';

import type { TenantNetworkCreateRow } from '../client-types';
import type { TenantNetworkStoresConfig } from '../react';
import { useAddressCheck } from './address-check';
import { findNode, parentChoices, type TenantNetworkNode } from './model';
import { NameField, PanelFrame, PanelRefusal, ParentField, useOneAtATime, type SharedPanelProps } from './panel-parts';
import { AddressField, firstRefused, StoreTextField, storeRefusals, type StoreRefusals } from './store-parts';

interface NewStorePanelProps extends SharedPanelProps {
  readonly networks: readonly TenantNetworkNode[];
  readonly stores: TenantNetworkStoresConfig;
}

/** An e-mail's shape, enough to catch a slip of the keyboard; the host's hook judges the rest. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function NewStorePanel({ copy, client, onError, networks, stores, onClose, onDone }: NewStorePanelProps): JSX.Element {
  const storeCopy = stores.copy;
  const choices = networks.flatMap((network) => parentChoices(network));
  const [name, setName] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const [parentId, setParentId] = useState(choices[0]?.id ?? '');
  const [contact, setContact] = useState('');
  const [refusals, setRefusals] = useState<StoreRefusals>({});
  const [busy, once] = useOneAtATime();
  const refs = {
    name: useRef<HTMLInputElement | null>(null),
    address: useRef<HTMLInputElement | null>(null),
    contact: useRef<HTMLInputElement | null>(null),
    code: useRef<HTMLInputElement | null>(null),
  };

  const parent = networks.map((network) => findNode([network], parentId)).find(Boolean)?.place;
  const proposed = name.trim() === '' || !parent ? '' : stores.addressFor({ name: name.trim(), parent });
  const address = typed ?? proposed;
  const check = useAddressCheck({ client, onError, parentId, address });

  const refuse = (next: StoreRefusals): void => {
    setRefusals(next);
    const field = firstRefused(next);
    if (field) refs[field].current?.focus();
  };

  const clear = (field: keyof StoreRefusals): void => {
    if (refusals[field] !== undefined) setRefusals({ ...refusals, [field]: undefined, panel: undefined });
  };

  const local = (trimmed: string, email: string): StoreRefusals | undefined => {
    if (trimmed === '') return { name: copy.nameRequired };
    if (address === '') return { address: storeCopy.addressRequired };
    if (check.kind === 'taken' && check.address === address) return { address: storeCopy.addressTaken(address) };
    if (email !== '' && !EMAIL.test(email)) return { contact: storeCopy.contactInvalid };
    return undefined;
  };

  const submit = (): Promise<void> =>
    once(async () => {
      const trimmed = name.trim();
      const email = contact.trim();
      const refused = local(trimmed, email);
      if (refused) return refuse(refused);
      if (!parent) return;
      setRefusals({});
      const row: TenantNetworkCreateRow = {
        kind: 'unit',
        parentId: parent.id,
        name: trimmed,
        address,
        ...(email === '' ? {} : { contactEmail: email }),
      };
      let answer;
      try {
        answer = await client.writePlaces({ rows: [row] });
      } catch (error) {
        onError(error, 'tenant-network.create-store');
        setRefusals({ panel: copy.refusals.lost });
        return;
      }
      if (!answer.ok) return refuse(storeRefusals(copy, storeCopy, answer, { address, moved: false, codeChanged: false }));
      const id = answer.data.results[0]?.id;
      if (id === undefined) {
        setRefusals({ panel: copy.refusals.failed });
        return;
      }
      onDone({
        kind: 'created',
        place: { id, parentId: parent.id, kind: 'unit', name: trimmed, address, code: null, canManage: true },
      });
    });

  return (
    <PanelFrame
      copy={copy}
      title={storeCopy.addStore}
      testId="tenant-network-new-store"
      onClose={onClose}
      actions={
        <Button variant="solid" loading={busy} onClick={() => void submit()} dataTestId="tenant-network-create-store">
          {storeCopy.createStore}
        </Button>
      }
    >
      <NameField
        label={storeCopy.storeName}
        placeholder={storeCopy.storeNamePlaceholder}
        value={name}
        error={refusals.name}
        onChange={(value) => {
          setName(value);
          clear('name');
        }}
        inputRef={refs.name}
      />
      <AddressField
        storeCopy={storeCopy}
        value={address}
        check={check}
        error={refusals.address}
        onChange={(value) => {
          setTyped(stores.normalizeAddress(value));
          clear('address');
        }}
        inputRef={refs.address}
      />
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
      <StoreTextField
        label={storeCopy.contact}
        placeholder={storeCopy.contactPlaceholder}
        type="email"
        value={contact}
        error={refusals.contact}
        onChange={(value) => {
          setContact(value);
          clear('contact');
        }}
        inputRef={refs.contact}
        testId="tenant-network-panel-contact"
      />
      <Text color="secondary">{storeCopy.storeHint}</Text>
      <PanelRefusal text={refusals.panel} />
    </PanelFrame>
  );
}
