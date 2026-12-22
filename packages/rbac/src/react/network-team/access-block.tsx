'use client';

import type { JSX } from 'react';

import { Alert } from '@12-apps/ui/data-display/Alert';
import { Button } from '@12-apps/ui/form/Button';
import { CategorySelect } from '@12-apps/ui/form/CategorySelect';
import { Checkbox } from '@12-apps/ui/form/Checkbox';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import type { AccessBlock } from './access-draft';
import type { NetworkTeamCopy } from './copy';
import { placeLabel, type RowWords } from './people-rows';
import { roleGroupsAt, type RoleGroup } from './tree';
import type { NetworkPlace, NetworkRole } from './types';

/**
 * One access of the panel (contract C-Q4, R-Q3, E-Q4, T-Q5): "Onde", the
 * roles that exist there in their groups, the lines for roles that came off,
 * the root's note and "Tirar este acesso".
 */

interface AccessBlockViewProps {
  words: RowWords;
  block: AccessBlock;
  /** Its position, for the test ids (`network-team-access-<n>`). */
  index: number;
  /** The places the viewer may give at (R-Q5), as the picker's options. */
  placeOptions: { id: string; name: string; parentId: string | null }[];
  grantable: readonly string[];
  /**
   * At a place the viewer does not manage (R-Q5): its place and roles are
   * shown, and nothing in it moves, ticks or comes off.
   */
  locked: boolean;
  canRemove: boolean;
  onMove: (placeId: string) => void;
  onToggle: (role: string, checked: boolean) => void;
  onRemove: () => void;
}

function groupTitle(copy: NetworkTeamCopy, group: RoleGroup, place: NetworkPlace): string {
  if (group.kind === 'management') return copy.panel.managementRoles;
  if (group.kind === 'store') return copy.panel.ownStoreRoles(place.name);
  return place.kind === 'store' ? copy.panel.storeRoles : copy.panel.storesRoles;
}

/**
 * The roles a group offers here: what the viewer may give, and what the access
 * already holds that they may not (ticked and locked, so a save never drops it).
 */
function offeredRoles(
  group: RoleGroup,
  held: readonly string[],
  grantable: readonly string[],
): NetworkRole[] {
  return group.roles.filter((role) => grantable.includes(role.name) || held.includes(role.name));
}

function RoleGroupView(props: {
  title: string;
  roles: readonly NetworkRole[];
  block: AccessBlock;
  grantable: readonly string[];
  /** Locked (R-Q5): the roles it holds read as text at full ink, never as disabled ticks. */
  locked: boolean;
  onToggle: (role: string, checked: boolean) => void;
  testId: string;
}): JSX.Element {
  const { testId } = props;
  return (
    <Stack gap={0.25} dataTestId={testId}>
      <Text variant="caption" fade={false} color="secondary" weight="medium">
        {props.title}
      </Text>
      {props.locked ? (
        <Text dataTestId={`${testId}-held`}>{props.roles.map((role) => role.label).join(', ')}</Text>
      ) : (
        props.roles.map((role) => (
          <Checkbox
            key={role.name}
            label={role.label}
            checked={props.block.roles.includes(role.name)}
            disabled={!props.grantable.includes(role.name)}
            onChange={(_event, checked) => props.onToggle(role.name, checked)}
            dataTestId={`${testId}-${role.name}`}
          />
        ))
      )}
    </Stack>
  );
}

/** "Onde": the picker, or the place in words when the block is locked. */
function WhereField(props: AccessBlockViewProps & { testId: string }): JSX.Element {
  const { words, block, testId } = props;
  const { copy } = words;
  if (props.locked) {
    return (
      <Stack gap={0.25} dataTestId={`${testId}-where-locked`}>
        <Text variant="caption" fade={false} color="secondary" weight="medium">
          {copy.panel.where}
        </Text>
        <Text weight="semibold">{placeLabel(words, block.placeId)}</Text>
        <Text variant="caption" fade={false} color="secondary">
          {copy.panel.lockedNote}
        </Text>
      </Stack>
    );
  }
  return (
    <CategorySelect
      mode="single"
      allowParentSelection
      clearable={false}
      copy={copy.placePicker}
      label={copy.panel.where}
      options={props.placeOptions}
      value={block.placeId}
      onChange={(placeId) => {
        if (placeId !== null) props.onMove(placeId);
      }}
      fullWidth
      size="sm"
      dataTestId={`${testId}-where`}
    />
  );
}

export function AccessBlockView(props: AccessBlockViewProps): JSX.Element {
  const { words, block } = props;
  const { copy } = words;
  const place = words.tree.byId.get(block.placeId);
  const testId = `network-team-access-${props.index}`;
  // A locked block offers no role: it shows what it holds, as text.
  const grantable = props.locked ? [] : props.grantable;
  const groups = place
    ? roleGroupsAt(words.roles, place)
        .map((group) => ({ group, roles: offeredRoles(group, block.roles, grantable) }))
        .filter((entry) => entry.roles.length > 0)
    : [];
  return (
    <Stack gap={1.5} p={2} radius="md" bordered dataTestId={testId}>
      <WhereField {...props} testId={testId} />
      {place &&
        groups.map(({ group, roles }) => (
          <RoleGroupView
            key={group.kind}
            title={groupTitle(copy, group, place)}
            roles={roles}
            block={block}
            grantable={grantable}
            locked={props.locked}
            onToggle={props.onToggle}
            testId={`${testId}-${group.kind}`}
          />
        ))}
      {block.dropped.map((dropped) => (
        <Alert
          key={dropped.label}
          variant="danger"
          role="alert"
          description={
            dropped.where === 'stores'
              ? copy.panel.roleGoneAtStores(dropped.label)
              : copy.panel.roleGoneHere(dropped.label)
          }
          dataTestId={`${testId}-dropped`}
        />
      ))}
      {block.placeId === words.tree.rootId && (
        <Text variant="caption" fade={false} color="secondary" dataTestId={`${testId}-root-note`}>
          {copy.panel.rootNote}
        </Text>
      )}
      {props.canRemove && !props.locked && (
        <Stack align="start">
          <Button
            variant="text"
            size="sm"
            color="danger"
            onClick={props.onRemove}
            dataTestId={`${testId}-remove`}
          >
            {copy.panel.removeAccess}
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
