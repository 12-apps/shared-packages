/**
 * What every network panel shares: the refusal words and where each is
 * drawn, the side panel frame (ADR 0369), one write at a time, the name and
 * "where it sits" fields, and what a panel hands back.
 */
import { Alert } from '@12-apps/ui/data-display/Alert';
import { Dialog, DialogActions, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { Input } from '@12-apps/ui/form/Input';
import { Select } from '@12-apps/ui/form/Select';
import { Stack } from '@12-apps/ui/layout/Stack';
import { useRef, useState, type JSX } from 'react';

import type {
  TenantNetworkAnswer,
  TenantNetworkClient,
  TenantNetworkProblem,
  TenantNetworkTreePlace,
} from '../client-types';
import type { TenantNetworkCopy, TenantNetworkRefusalCopy } from './copy';
import { problemSpot, type TenantNetworkParentChoice } from './model';

const BY_CODE: ReadonlyMap<string, keyof TenantNetworkRefusalCopy> = new Map([
  ['forbidden', 'forbidden'],
  ['other-network', 'forbidden'],
  ['unknown-place', 'gone'],
  ['address-taken', 'nameTaken'],
  ['code-taken', 'codeTaken'],
  ['cycle', 'badParent'],
  ['not-a-group', 'badParent'],
  ['kind', 'badParent'],
  ['moved', 'changed'],
  ['has-units', 'hasUnits'],
]);

function byStatus(status: number): keyof TenantNetworkRefusalCopy {
  if (status === 403) return 'forbidden';
  if (status === 404) return 'gone';
  return status >= 500 || status === 0 ? 'failed' : 'invalid';
}

/** The words for a refusal: by its code, else by the status. */
export function refusalText(
  copy: TenantNetworkCopy,
  answer: { readonly status: number; readonly problems: readonly TenantNetworkProblem[] },
  problem?: TenantNetworkProblem,
): string {
  const code = problem?.code ?? answer.problems[0]?.code;
  const key = code === undefined ? byStatus(answer.status) : (BY_CODE.get(code) ?? 'invalid');
  return copy.refusals[key];
}

/** The refusals of one answer, sorted to the spot each is drawn at. */
export interface Refusals {
  readonly name?: string;
  readonly parent?: string;
  readonly panel?: string;
}

export function sortRefusals(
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

export function PanelFrame({ copy, title, testId, onClose, children, actions }: PanelFrameProps): JSX.Element {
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
export function useOneAtATime(): [boolean, (run: () => Promise<void>) => Promise<void>] {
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
  readonly placeholder?: string;
  readonly value: string;
  readonly error?: string;
  readonly onChange: (value: string) => void;
  readonly inputRef: React.RefObject<HTMLInputElement | null>;
}

export function NameField({ label, placeholder, value, error, onChange, inputRef }: NameFieldProps): JSX.Element {
  return (
    <Input
      label={label}
      placeholder={placeholder}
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

export function ParentField({ copy, choices, value, error, onChange }: ParentFieldProps): JSX.Element {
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
  | { readonly kind: 'patched'; readonly id: string; readonly patch: { name?: string; code?: string | null; parentId?: string } }
  /** `parentId`: where the deleted group sat, so focus lands on what is left there. */
  | { readonly kind: 'deleted'; readonly ids: readonly string[]; readonly parentId: string | null };

export interface SharedPanelProps {
  readonly copy: TenantNetworkCopy;
  readonly client: TenantNetworkClient;
  /** The host's error reporter, told of every client call that threw. */
  readonly onError: (error: unknown, context: string) => void;
  readonly onClose: () => void;
  readonly onDone: (result: TenantNetworkPanelResult) => void;
}

/** A refusal that belongs to no one field, at the panel's foot. */
export function PanelRefusal({ text }: { readonly text?: string }): JSX.Element | null {
  return text ? <Alert variant="danger" description={text} dataTestId="tenant-network-panel-refusal" /> : null;
}
