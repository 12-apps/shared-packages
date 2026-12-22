'use client';

import { useMemo, useState, type JSX } from 'react';

import { CategorySelect } from '@12-apps/ui/form/CategorySelect';
import { Input } from '@12-apps/ui/form/Input';
import { ToggleGroup } from '@12-apps/ui/form/ToggleGroup';
import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import {
  InviteRow,
  InvitesToggle,
  PersonRow,
  UnitBlockView,
  placeLabel,
  type RowWords,
} from './people-rows';
import { cutInvites, foldText, inviteRows, personRows, unitBlocks, type RosterFilter } from './roster';
import type { NetworkInvite, NetworkPerson, NetworkTeamSnapshot } from './types';

/**
 * The Pessoas tab (contract T-Q1 to L-Q2): the filters' row and the list, by
 * person or by place. The filter lives in the screen, because the panel's
 * "+ Outro acesso" starts on its place (C-Q5).
 */

export type NetworkTeamView = 'person' | 'place';

export interface PeopleTabProps {
  words: RowWords;
  snapshot: NetworkTeamSnapshot;
  filter: RosterFilter;
  onFilter: (filter: RosterFilter) => void;
  view: NetworkTeamView;
  onView: (view: NetworkTeamView) => void;
  onEditPerson: (person: NetworkPerson) => void;
  onEditInvite: (invite: NetworkInvite) => void;
}

/** The tree for a place picker: the root reads "Toda a rede", a parent left out is the top. */
export function placeOptions(
  words: RowWords,
  places: readonly { id: string; parentId: string | null }[],
): { id: string; name: string; parentId: string | null }[] {
  const ids = new Set(places.map((place) => place.id));
  return places.map((place) => ({
    id: place.id,
    name: placeLabel(words, place.id),
    parentId: place.parentId !== null && ids.has(place.parentId) ? place.parentId : null,
  }));
}

function Filters(props: PeopleTabProps): JSX.Element {
  const { copy } = props.words;
  const options = useMemo(
    () => placeOptions(props.words, props.snapshot.places),
    [props.words, props.snapshot.places],
  );
  return (
    <Box direction="row" wrap align="center" gap={1} dataTestId="network-team-filters">
      <Box grow={1} basis={240} minWidth={200}>
        <Input
          type="search"
          placeholder={copy.search}
          aria-label={copy.search}
          value={props.filter.search}
          onChange={(event) => props.onFilter({ ...props.filter, search: event.target.value })}
          fullWidth
          size="sm"
          dataTestId="network-team-search"
        />
      </Box>
      <Box grow={1} basis={200} minWidth={180}>
        <CategorySelect
          mode="single"
          allowParentSelection
          copy={copy.placePicker}
          options={options}
          value={props.filter.placeId}
          onChange={(placeId) => props.onFilter({ ...props.filter, placeId })}
          placeholder={copy.allPlaces}
          fullWidth
          size="sm"
          dataTestId="network-team-place"
        />
      </Box>
      <ToggleGroup
        variant="exclusive"
        aria-label={copy.view.ariaLabel}
        options={[
          { value: 'person', label: copy.view.byPerson },
          { value: 'place', label: copy.view.byPlace },
        ]}
        value={props.view}
        onChange={(_event: unknown, value: unknown) => {
          if (value === 'person' || value === 'place') props.onView(value);
        }}
        size="sm"
        dataTestId="network-team-view"
      />
    </Box>
  );
}

function NobodyFound(props: { text: string }): JSX.Element {
  return (
    <Box py={3}>
      <Text color="secondary" dataTestId="network-team-nobody">
        {props.text}
      </Text>
    </Box>
  );
}

function ByPerson(props: PeopleTabProps & { searching: boolean }): JSX.Element {
  const { words, snapshot, filter } = props;
  const [open, setOpen] = useState(false);
  const invites = inviteRows(snapshot.invites, words.tree, filter);
  const people = personRows(snapshot.people, words.tree, filter);
  const cut = cutInvites(invites, open, props.searching);
  if (invites.length === 0 && people.length === 0) return <NobodyFound text={words.copy.nobodyFound} />;
  return (
    <Stack divider dataTestId="network-team-by-person">
      {cut.shown.map((row) => (
        <InviteRow
          key={row.invite.id}
          words={words}
          invite={row.invite}
          accesses={row.accesses}
          onEdit={() => props.onEditInvite(row.invite)}
        />
      ))}
      {cut.toggle && (
        <InvitesToggle
          copy={words.copy}
          open={open}
          hidden={cut.hidden}
          onToggle={() => setOpen((value) => !value)}
          testId="network-team-invites-toggle"
        />
      )}
      {people.map((row) => (
        <PersonRow
          key={row.person.userId}
          words={words}
          person={row.person}
          accesses={row.accesses}
          onEdit={() => props.onEditPerson(row.person)}
        />
      ))}
    </Stack>
  );
}

function ByPlace(props: PeopleTabProps & { searching: boolean }): JSX.Element {
  const { words, snapshot } = props;
  const blocks = unitBlocks(snapshot.people, snapshot.invites, words.tree, props.filter);
  if (blocks.length === 0) return <NobodyFound text={words.copy.nobodyFound} />;
  return (
    <Stack divider dataTestId="network-team-by-place">
      {blocks.map((block) => (
        <UnitBlockView
          key={block.place.id}
          words={words}
          block={block}
          searching={props.searching}
          onEditPerson={props.onEditPerson}
          onEditInvite={props.onEditInvite}
        />
      ))}
    </Stack>
  );
}

export function PeopleTab(props: PeopleTabProps): JSX.Element {
  const searching = foldText(props.filter.search) !== '';
  return (
    <Stack gap={2} pt={2} dataTestId="network-team-people">
      <Filters {...props} />
      {props.view === 'person' ? (
        <ByPerson {...props} searching={searching} />
      ) : (
        <ByPlace {...props} searching={searching} />
      )}
    </Stack>
  );
}
