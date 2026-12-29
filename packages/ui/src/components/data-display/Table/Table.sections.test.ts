import { describe, expect, it } from 'vitest';

import { drawnSections, tableRows } from './Table.model';

const row = (id: string) => ({ id });

describe('a table\'s sections', () => {
  it('tableRows is every section\'s rows in order, else the data itself', () => {
    const data = [row('z')];
    expect(tableRows({ data })).toBe(data);
    expect(tableRows({})).toBeUndefined();
    expect(tableRows({ data, sections: [{ key: 'a', data: [row('1')] }, { key: 'b', data: [row('2'), row('3')] }] })).toEqual([
      row('1'),
      row('2'),
      row('3'),
    ]);
  });

  it('drawnSections drops an empty section and starts each at its first row\'s index', () => {
    const drawn = drawnSections([
      { key: 'a', title: 'A', data: [row('1'), row('2')] },
      { key: 'b', title: 'B', data: [] },
      { key: 'c', title: 'C', data: [row('3')] },
    ]);
    expect(drawn.map(({ key, start }) => [key, start])).toEqual([['a', 0], ['c', 2]]);
  });

  it('a heading shows only for a title that draws something', () => {
    const titles = ['Named', 0, '', null, undefined, false];
    const drawn = drawnSections(titles.map((title, at) => ({ key: String(at), title, data: [row(String(at))] })));
    expect(drawn.map(({ headed }) => headed)).toEqual([true, true, false, false, false, false]);
  });
});
