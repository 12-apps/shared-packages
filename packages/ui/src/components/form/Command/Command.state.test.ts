/** How the shared `Command` code puts its items into groups, for both renderers. */
import { describe, expect, it } from 'vitest';

import { groupItems } from './Command.state';
import type { CommandItem } from './Command.types';

const item = (id: string, category?: string): CommandItem => ({ id, label: id, category });
const drawn = (items: CommandItem[]) =>
  Object.entries(groupItems(items, true)).map(([category, group]) => [category, group.map(({ id }) => id)]);

describe('groupItems', () => {
  it.each(['constructor', 'toString', '__proto__'])('lists a group named %s like any other, in its place', (name) => {
    expect(drawn([item('a', 'File'), item('b', name), item('c', 'Edit'), item('d', name)])).toEqual([
      ['File', ['a']],
      [name, ['b', 'd']],
      ['Edit', ['c']],
    ]);
  });

  it('keeps the order of an object: whole numbers first, then the others as they first appear', () => {
    expect(drawn([item('a', 'File'), item('b', '10'), item('c'), item('d', '2')]).map(([category]) => category)).toEqual([
      '2',
      '10',
      'File',
      '',
    ]);
  });
});
