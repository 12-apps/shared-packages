'use client';

import { useState, type JSX } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { NetworkTeamCopy } from './copy';
import { cutInvites, dayMonth, firstName, type UnitBlock } from './roster';
import type { PlaceTree } from './tree';
import type { NetworkAccess, NetworkInvite, NetworkPerson, NetworkRole } from './types';

/**
 * The rows of the Pessoas tab: a person, an invite, the invites' cut and a
 * block of "Por unidade" (contract R-Q1, R-Q2, E-Q3, C-Q11, T-Q2). Stateless
 * but for a block's own "Ver mais".
 */

/** How many chips a row shows before "+N" (R-Q1). */
const CHIPS_SHOWN = 3;

/** How a row's words are built: the root's name, the roles' labels. */
export interface RowWords {
  copy: NetworkTeamCopy;
  tree: PlaceTree;
  roles: readonly NetworkRole[];
  /**
   * Whether the viewer may change anyone here: they manage the team at a place
   * and may give a role there (R-Q5), as the server computed. Off, a row is
   * shown and is no button: no "Editar", no panel (FUT-8315).
   */
  editable: boolean;
}

export function placeLabel(words: RowWords, placeId: string): string {
  if (placeId === words.tree.rootId) return words.copy.root;
  return words.tree.byId.get(placeId)?.name ?? placeId;
}

function rolesLabel(words: RowWords, names: readonly string[]): string {
  return names
    .map((name) => words.roles.find((role) => role.name === name)?.label ?? name)
    .join(', ');
}

function chipLabels(words: RowWords, accesses: readonly NetworkAccess[]): string[] {
  const labels = accesses.map((access) =>
    words.copy.chip(placeLabel(words, access.placeId), rolesLabel(words, access.roles)),
  );
  if (labels.length <= CHIPS_SHOWN) return labels;
  return [...labels.slice(0, CHIPS_SHOWN), words.copy.moreChips(labels.length - CHIPS_SHOWN)];
}

interface TeamRowProps {
  title: string;
  subtitle: string;
  /** An expired invite's sentence reads in the error colour (E-Q3). */
  late?: boolean;
  chips: readonly string[];
  editLabel: string;
  /** Unset for a viewer who may change nothing: the row is shown, never a button. */
  onEdit?: () => void;
  testId: string;
}

/** The row's name, the line under it and the chips under both. */
function RowText(props: TeamRowProps): JSX.Element {
  return (
    <Stack gap={0.5} grow={1} minWidth={0}>
      <Text weight="semibold" truncate>
        {props.title}
      </Text>
      <Text variant="caption" fade={false} color={props.late ? 'danger' : 'secondary'} truncate>
        {props.subtitle}
      </Text>
      {props.chips.length > 0 && (
        <Box direction="row" wrap gap={0.5}>
          {props.chips.map((label, index) => (
            <Chip key={`${index}-${label}`} label={label} size="sm" variant="soft" />
          ))}
        </Box>
      )}
    </Stack>
  );
}

/**
 * One row: name, the line under it, the chips under both, and "Editar" (L-Q2).
 * The whole row is the button, as the prototype draws it: "Editar" is its
 * words, not a control of its own.
 * For a viewer who may change nothing it is shown and is no button.
 */
function TeamRow(props: TeamRowProps): JSX.Element {
  if (!props.onEdit) {
    return (
      <Box dataTestId={props.testId} direction="row" align="center" py={1.5}>
        <RowText {...props} />
      </Box>
    );
  }
  return (
    <Box dataTestId={props.testId}>
      <RowButton
        aria-label={`${props.editLabel} ${props.title}`}
        onClick={props.onEdit}
        direction="row"
        align="center"
        gap={1}
        py={1.5}
        data-testid={`${props.testId}-edit`}
      >
        <RowText {...props} />
        <Text weight="semibold" color="primary">
          {props.editLabel}
        </Text>
      </RowButton>
    </Box>
  );
}

export function inviteSentence(copy: NetworkTeamCopy, invite: NetworkInvite): string {
  return invite.expired
    ? copy.invite.expired(dayMonth(invite.expiresAt))
    : copy.invite.sent(dayMonth(invite.sentAt));
}

export function PersonRow(props: {
  words: RowWords;
  person: NetworkPerson;
  accesses: readonly NetworkAccess[];
  onEdit: () => void;
}): JSX.Element {
  const { words, person } = props;
  return (
    <TeamRow
      title={person.name}
      subtitle={person.email}
      chips={chipLabels(words, props.accesses)}
      editLabel={words.copy.edit}
      onEdit={words.editable ? props.onEdit : undefined}
      testId={`network-team-person-${person.userId}`}
    />
  );
}

export function InviteRow(props: {
  words: RowWords;
  invite: NetworkInvite;
  accesses: readonly NetworkAccess[];
  onEdit: () => void;
}): JSX.Element {
  const { words, invite } = props;
  return (
    <TeamRow
      title={invite.email}
      subtitle={inviteSentence(words.copy, invite)}
      late={invite.expired}
      chips={chipLabels(words, props.accesses)}
      editLabel={words.copy.edit}
      onEdit={words.editable ? props.onEdit : undefined}
      testId={`network-team-invite-${invite.id}`}
    />
  );
}

/** The text button under the first 3 invites: "Ver mais N convites" / "Ver menos" (C-Q11). */
export function InvitesToggle(props: {
  copy: NetworkTeamCopy;
  open: boolean;
  hidden: number;
  onToggle: () => void;
  testId: string;
}): JSX.Element {
  return (
    <Button variant="text" size="sm" fullWidth onClick={props.onToggle} dataTestId={props.testId}>
      {props.open ? props.copy.invite.showLess : props.copy.invite.showMore(props.hidden)}
    </Button>
  );
}

/** "1 pessoa · mais 2 de cima: Marina, Tomás" (T-Q2; invites never count, R-Q12). */
export function blockCount(copy: NetworkTeamCopy, block: UnitBlock): string {
  const here = copy.block.people(block.people.length);
  if (block.fromAbove.length === 0) return here;
  const names = block.fromAbove.slice(0, 2).map((person) => firstName(person.name));
  return here + copy.block.fromAbove(block.fromAbove.length, names, block.fromAbove.length > 2);
}

interface UnitBlockViewProps {
  words: RowWords;
  block: UnitBlock;
  searching: boolean;
  onEditPerson: (person: NetworkPerson) => void;
  onEditInvite: (invite: NetworkInvite) => void;
}

/** One place of "Por unidade": its name, its count, its invites (own cut), its people. */
export function UnitBlockView(props: UnitBlockViewProps): JSX.Element {
  const { words, block } = props;
  const [open, setOpen] = useState(false);
  const cut = cutInvites(block.invites, open, props.searching);
  const testId = `network-team-block-${block.place.id}`;
  return (
    <Stack gap={0.5} py={1.5} dataTestId={testId}>
      <Text weight="semibold">{placeLabel(words, block.place.id)}</Text>
      <Text variant="caption" fade={false} color="secondary" dataTestId={`${testId}-count`}>
        {blockCount(words.copy, block)}
      </Text>
      <Stack divider>
        {cut.shown.map(({ invite, roles }) => (
          <InviteRow
            key={invite.id}
            words={words}
            invite={invite}
            accesses={[{ placeId: block.place.id, roles }]}
            onEdit={() => props.onEditInvite(invite)}
          />
        ))}
        {cut.toggle && (
          <InvitesToggle
            copy={words.copy}
            open={open}
            hidden={cut.hidden}
            onToggle={() => setOpen((value) => !value)}
            testId={`${testId}-invites-toggle`}
          />
        )}
        {block.people.map(({ person, roles }) => (
          <TeamRow
            key={person.userId}
            title={person.name}
            subtitle={person.email}
            chips={[rolesLabel(words, roles)]}
            editLabel={words.copy.edit}
            onEdit={words.editable ? () => props.onEditPerson(person) : undefined}
            testId={`${testId}-person-${person.userId}`}
          />
        ))}
      </Stack>
    </Stack>
  );
}
