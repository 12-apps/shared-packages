/** How the shared `CommandPalette` code puts its commands into groups, for both renderers. */
import { describe, expect, it } from 'vitest';

import type { PaletteCommand } from './CommandPalette.base';
import { groupByCategory } from './CommandPalette.state';

const command = (id: string, category?: string): PaletteCommand => ({ id, label: id, category, action: () => undefined });
const drawn = (commands: PaletteCommand[]) =>
  Object.entries(groupByCategory(commands, 'Other')).map(([category, group]) => [category, group.map(({ id }) => id)]);

describe('groupByCategory', () => {
  it.each(['constructor', 'toString', '__proto__'])('lists a group named %s like any other, in its place', (name) => {
    expect(drawn([command('a', 'Go'), command('b', name), command('c'), command('d', name)])).toEqual([
      ['Go', ['a']],
      [name, ['b', 'd']],
      ['Other', ['c']],
    ]);
  });

  it('keeps the order of an object: whole numbers first, then the others as they first appear', () => {
    expect(
      drawn([command('a', 'Go'), command('b', '10'), command('c'), command('d', '2')]).map(([category]) => category),
    ).toEqual(['2', '10', 'Go', 'Other']);
  });
});
