import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Stack } from '@12-apps/ui/layout/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { matchesSearch } from '../network-team/roster';
import type { NetworkPerson } from '../network-team/types';

import type { StoreChainCopy } from './copy';
import type { StoreChainSnapshot } from './types';

/** "Da rede" on Equipe: name, place and role, with nothing to press (T-Q6). */

function accessLines(
  copy: StoreChainCopy,
  snapshot: StoreChainSnapshot,
  person: NetworkPerson,
): string[] {
  return person.accesses.map((access) => {
    const place = snapshot.places.find((candidate) => candidate.id === access.placeId);
    let label = place?.name ?? access.placeId;
    if (place?.kind === 'network') label = copy.root;
    if (place?.kind === 'group') label = copy.group(place.name);
    const roles = access.roles.map(
      (name) => snapshot.roles.find((role) => role.name === name)?.label ?? name,
    );
    return copy.access(label, roles.join(', '));
  });
}

/** "Da rede" and its line, over whatever that section has to show. */
export function ChainSection(props: { copy: StoreChainCopy; children: ReactNode }): JSX.Element {
  return (
    <Stack gap={1}>
      <Stack>
        <Text weight="semibold">{props.copy.chainSection}</Text>
        <Text variant="caption" fade={false} color="secondary">
          {props.copy.chainHint}
        </Text>
      </Stack>
      {props.children}
    </Stack>
  );
}

export function ChainPeople(props: {
  copy: StoreChainCopy;
  snapshot: StoreChainSnapshot;
  search: string;
}): JSX.Element {
  const { copy, snapshot } = props;
  const people = snapshot.people
    .filter((person) => matchesSearch(props.search, person.name, person.email))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return (
    <Box dataTestId="store-chain-accesses">
      <ChainSection copy={copy}>
        {people.length === 0 ? (
          <Text color="secondary" dataTestId="store-chain-nobody">
            {copy.nobodyFound}
          </Text>
        ) : (
          <Box bordered radius="md">
            <Stack divider>
              {people.map((person) => (
                <Box key={person.userId} py={1.5} px={2} dataTestId={`store-chain-person-${person.userId}`}>
                  <Stack gap={0.5} minWidth={0}>
                    <Text weight="semibold" truncate>
                      {person.name}
                    </Text>
                    {accessLines(copy, snapshot, person).map((line) => (
                      <Text key={line} variant="caption" fade={false} color="secondary">
                        {line}
                      </Text>
                    ))}
                  </Stack>
                </Box>
              ))}
            </Stack>
          </Box>
        )}
      </ChainSection>
    </Box>
  );
}
