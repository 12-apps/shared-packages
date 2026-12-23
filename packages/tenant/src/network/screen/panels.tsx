/**
 * The network's panels: a new group, a group's edit (name, where it sits,
 * delete), and the network's own name. Each is the library's side panel
 * (ADR 0369: at the right edge from 900px, a bottom sheet below), and the
 * delete's confirmation stays inside the group's panel (its decision 5) as
 * the library's in-place confirmation (ADR 0150).
 */
import { Alert } from '@12-apps/ui/data-display/Alert';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { InlineConfirm } from '@12-apps/ui/feedback/InlineConfirm';
import { Button } from '@12-apps/ui/form/Button';
import { Input } from '@12-apps/ui/form/Input';
import { Select } from '@12-apps/ui/form/Select';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';
import { useRef, useState, type JSX } from 'react';

import type {
  TenantNetworkAnswer,
  TenantNetworkClient,
  TenantNetworkProblem,
  TenantNetworkTreePlace,
} from '../client-types';
import type { TenantNetworkCopy } from './copy';
import {
  findNode,
  parentChoices,
  problemSpot,
  type TenantNetworkNode,
  type TenantNetworkParentChoice,
} from './model';

/** The words for a refusal: by its code, else by the status. */
export function refusalText(
  copy: TenantNetworkCopy,
  answer: { readonly status: number; readonly problems: readonly TenantNetworkProblem[] },
  problem?: TenantNetworkProblem,
): string {
  const code = problem?.code ?? answer.problems[0]?.code;
  const { refusals } = copy;
  switch (code) {
    case 'forbidden':
    case 'other-network':
      return refusals.forbidden;
    case 'unknown-place':
      return refusals.gone;
    case 'address-taken':
      return refusals.nameTaken;
    case 'code-taken':
      return refusals.codeTaken;
    case 'cycle':
    case 'not-a-group':
    case 'kind':
      return refusals.badParent;
    case 'moved':
      return refusals.changed;
    case 'has-units':
      return refusals.hasUnits;
    case undefined:
      if (answer.status === 403) return refusals.forbidden;
      if (answer.status === 404) return refusals.gone;
      return answer.status >= 500 || answer.status === 0 ? refusals.failed : refusals.invalid;
    default:
      return refusals.invalid;
  }
}

/** The refusals of one answer, sorted to the spot each is drawn at. */
interface Refusals {
  readonly name?: string;
  readonly parent?: string;
  readonly panel?: string;
}

function sortRefusals(
  copy: TenantNetworkCopy,
  answer: Extract<TenantNetworkAnswer<unknown>, { ok: false }>,
  moved: boolean,
): Refusals {
  if (answer.problems.length === 0) return { panel: refusalText(copy, answer) };
  const out: { name?: string; parent?: string; panel?: string } = {};
  for (const problem of answer.problems) {
    const spot = problemSpot(problem, moved);
    out[spot] ??= refusalText(copy, answer, problem);
  }
  return out;
}

const NAME_FIELD = 'tenant-network-panel-name';
const PARENT_FIELD = 'tenant-network-panel-parent';

interface PanelFrameProps {
  readonly copy: TenantNetworkCopy;
  readonly title: string;
  readonly testId: string;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
  readonly actions: React.ReactNode;
}

function PanelFrame({ copy, title, testId, onClose, children, actions }: PanelFrameProps): JSX.Element {
  return (
    <Dialog
      open
      variant="side-panel"
      size="xs"
      title={title}
      closeLabel={copy.close}
      onClose={onClose}
      dataTestId={testId}
    >
      <DialogContent>
        <Stack gap={2}>{children}</Stack>
      </DialogContent>
      <DialogActions alignment="right">{actions}</DialogActions>
    </Dialog>
  );
}

/** One write at a time: a second press while the first is out is dropped. */
function useOneAtATime(): [boolean, (run: () => Promise<void>) => Promise<void>] {
  const out = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = async (run: () => Promise<void>): Promise<void> => {
    if (out.current) return;
    out.current = true;
    setBusy(true);
    try {
      await run();
    } finally {
      out.current = false;
      setBusy(false);
    }
  };
  return [busy, once];
}

interface NameFieldProps {
  readonly label: string;
  readonly value: string;
  readonly error?: string;
  readonly onChange: (value: string) => void;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
}

function NameField({ label, value, error, onChange, inputRef }: NameFieldProps): JSX.Element {
  return (
    <Input
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error !== undefined}
      helperText={error}
      fullWidth
      inputProps={{ ref: inputRef }}
      dataTestId={NAME_FIELD}
    />
  );
}

interface ParentFieldProps {
  readonly copy: TenantNetworkCopy;
  readonly choices: readonly TenantNetworkParentChoice[];
  readonly value: string;
  readonly error?: string;
  readonly onChange: (value: string) => void;
}

function ParentField({ copy, choices, value, error, onChange }: ParentFieldProps): JSX.Element {
  return (
    <Select
      label={copy.parent}
      options={choices.map((choice) => ({
        value: choice.id,
        label: choice.kind === 'network' ? copy.atNetwork(choice.name) : choice.name,
      }))}
      value={value}
      onChange={(event) => onChange(String(event.target.value))}
      error={error !== undefined}
      helperText={error}
      fullWidth
      wrapOptions
      dataTestId={PARENT_FIELD}
    />
  );
}

/** What a panel hands back when its write went through. */
export type TenantNetworkPanelResult =
  | { readonly kind: 'created'; readonly place: TenantNetworkTreePlace }
  | { readonly kind: 'patched'; readonly id: string; readonly patch: { name?: string; parentId?: string } }
  | { readonly kind: 'deleted'; readonly ids: readonly string[] };

interface SharedPanelProps {
  readonly copy: TenantNetworkCopy;
  readonly client: TenantNetworkClient;
  /** The host's error reporter, told of every client call that threw. */
  readonly onError: (error: unknown, context: string) => void;
  readonly onClose: () => void;
  readonly onDone: (result: TenantNetworkPanelResult) => void;
}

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
      {refusals.panel ? <Alert variant="danger" description={refusals.panel} dataTestId="tenant-network-panel-refusal" /> : null}
    </PanelFrame>
  );
}

export interface EditGroupPanelProps extends SharedPanelProps {
  readonly network: TenantNetworkNode;
  readonly group: TenantNetworkNode;
}

/**
 * A group's edit (C-J5): its name, where it sits (never itself nor anything
 * in it), the move hint, then why it cannot be deleted or the delete. Every
 * delete asks first, as a dangerous act (owner, FUT-8198 2026-12-22): it
 * takes the empty groups inside with it, and it cannot be undone.
 */
export function EditGroupPanel({ copy, client, onError, network, group, onClose, onDone }: EditGroupPanelProps): JSX.Element {
  const place = group.place;
  const choices = parentChoices(network, place.id);
  const startParent = place.parentId ?? '';
  const [name, setName] = useState(place.name);
  const [parentId, setParentId] = useState(startParent);
  const [refusals, setRefusals] = useState<Refusals>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, once] = useOneAtATime();
  const nameRef = useRef<HTMLInputElement | null>(null);
  const deleteRef = useRef<HTMLButtonElement | null>(null);

  // A parent the caller may not choose (it does not manage it) is still where
  // the group sits: it is shown, so the field never reads as empty.
  const current = findNode([network], startParent);
  const shown =
    current && !choices.some((choice) => choice.id === startParent)
      ? [
          {
            id: current.place.id,
            kind: current.place.kind === 'network' ? ('network' as const) : ('group' as const),
            name: current.place.name,
            depth: 0,
          },
          ...choices,
        ]
      : choices;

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
      if (patch.name === undefined && patch.parentId === undefined) {
        onClose();
        return;
      }
      setRefusals({});
      let answer;
      try {
        answer = await client.writePlaces({ rows: [{ id: place.id, ...patch }] });
      } catch (error) {
        onError(error, 'tenant-network.edit-group');
        setRefusals({ panel: copy.refusals.lost });
        return;
      }
      if (!answer.ok) {
        setRefusals(sortRefusals(copy, answer, patch.parentId !== undefined));
        return;
      }
      onDone({ kind: 'patched', id: place.id, patch });
    });

  const remove = async (): Promise<void> => {
    let answer;
    try {
      answer = await client.deletePlace(place.id, { confirm: true });
    } catch (error) {
      onError(error, 'tenant-network.delete-group');
      throw new Error(copy.refusals.lost);
    }
    if (!answer.ok) throw new Error(refusalText(copy, answer));
    onDone({ kind: 'deleted', ids: answer.data.deleted });
  };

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
      <ParentField
        copy={copy}
        choices={shown}
        value={parentId}
        error={refusals.parent}
        onChange={(value) => {
          setParentId(value);
          if (refusals.parent) setRefusals({ ...refusals, parent: undefined });
        }}
      />
      <Text color="secondary">{copy.moveHint}</Text>
      {refusals.panel ? <Alert variant="danger" description={refusals.panel} dataTestId="tenant-network-panel-refusal" /> : null}
      {group.units > 0 ? (
        <Text dataTestId="tenant-network-delete-blocked">{copy.deleteBlocked}</Text>
      ) : (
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
      )}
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
      {refusals.panel ? <Alert variant="danger" description={refusals.panel} dataTestId="tenant-network-panel-refusal" /> : null}
    </PanelFrame>
  );
}
