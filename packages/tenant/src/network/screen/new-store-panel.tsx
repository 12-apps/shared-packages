/**
 * "Adicionar loja" (C-J3, C-J8, E-J2, T-J3): the store's name, its address
 * (proposed from the name until the person types one, then theirs, made a
 * valid address as they type, and checked live), where it sits, and the
 * optional e-mail of who looks after it. The e-mail rides in the create row
 * to the host's after-create hook; the package sends nothing to anyone.
 */
import { Button } from '@12-apps/ui/form/Button';
import { Text } from '@12-apps/ui/typography/Text';
import { useState, type JSX } from 'react';

import type { TenantNetworkCreateRow } from '../client-types';
import type { TenantNetworkStoresConfig } from '../react';
import { useAddressCheck, type TenantNetworkAddressState } from './address-check';
import { findNode, parentChoices, type TenantNetworkNode } from './model';
import { NameField, PanelFrame, PanelRefusal, ParentField, useOneAtATime, type SharedPanelProps } from './panel-parts';
import { AddressField, StoreTextField, storeRefusals, useStoreRefusals, type StoreRefusals } from './store-parts';

interface NewStorePanelProps extends SharedPanelProps {
  readonly networks: readonly TenantNetworkNode[];
  readonly stores: TenantNetworkStoresConfig;
}

/** An e-mail's shape, enough to catch a slip of the keyboard; the host's hook judges the rest. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Written {
  readonly refusals?: StoreRefusals;
  readonly id?: string;
}

/** The one create row's write: the new store's id, or why it was refused. */
async function writeStore(props: NewStorePanelProps, row: TenantNetworkCreateRow): Promise<Written> {
  const { copy, client, onError, stores } = props;
  let answer;
  try {
    answer = await client.writePlaces({ rows: [row] });
  } catch (error) {
    onError(error, 'tenant-network.create-store');
    return { refusals: { panel: copy.refusals.lost } };
  }
  if (!answer.ok) {
    return { refusals: storeRefusals(copy, stores.copy, answer, { address: row.address, moved: false, codeChanged: false }) };
  }
  const id = answer.data.results[0]?.id;
  return id === undefined ? { refusals: { panel: copy.refusals.failed } } : { id };
}

/** Why the form cannot be sent as it is, before anything is sent. */
function localRefusal(
  props: NewStorePanelProps,
  form: { name: string; address: string; email: string; check: TenantNetworkAddressState },
): StoreRefusals | undefined {
  const storeCopy = props.stores.copy;
  if (form.name === '') return { name: props.copy.nameRequired };
  if (form.address === '') return { address: storeCopy.addressRequired };
  if (form.check.kind === 'taken' && form.check.address === form.address) {
    return { address: storeCopy.addressTaken(form.address) };
  }
  if (form.email !== '' && !EMAIL.test(form.email)) return { contact: storeCopy.contactInvalid };
  return undefined;
}

/** The form's state, its live address check, and its one-at-a-time submit. */
function useNewStore(props: NewStorePanelProps) {
  const { client, onError, networks, stores, onDone } = props;
  const choices = networks.flatMap((network) => parentChoices(network));
  const [name, setName] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const [parentId, setParentId] = useState(choices[0]?.id ?? '');
  const [contact, setContact] = useState('');
  const [busy, once] = useOneAtATime();
  const form = useStoreRefusals();

  const parent = networks.map((network) => findNode([network], parentId)).find(Boolean)?.place;
  const proposed = name.trim() === '' || !parent ? '' : stores.addressFor({ name: name.trim(), parent });
  const address = typed ?? proposed;
  const check = useAddressCheck({ client, onError, parentId, address });

  const submit = (): Promise<void> =>
    once(async () => {
      const trimmed = name.trim();
      const email = contact.trim();
      const refused = localRefusal(props, { name: trimmed, address, email, check });
      if (refused) return form.refuse(refused);
      if (!parent) return;
      form.refuse({});
      const row: TenantNetworkCreateRow = {
        kind: 'unit',
        parentId: parent.id,
        name: trimmed,
        address,
        ...(email === '' ? {} : { contactEmail: email }),
      };
      const written = await writeStore(props, row);
      if (written.id === undefined) return form.refuse(written.refusals ?? {});
      onDone({
        kind: 'created',
        place: { id: written.id, parentId: parent.id, kind: 'unit', name: trimmed, address, code: null, canManage: true },
      });
    });

  return { choices, name, setName, address, setTyped, parentId, setParentId, contact, setContact, check, busy, submit, form };
}

export function NewStorePanel(props: NewStorePanelProps): JSX.Element {
  const { copy, stores, onClose } = props;
  const storeCopy = stores.copy;
  const { choices, name, setName, address, setTyped, parentId, setParentId, contact, setContact, check, busy, submit, form } =
    useNewStore(props);
  const { refusals, refs, clear } = form;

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
