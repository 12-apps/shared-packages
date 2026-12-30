import { describe, expect, it } from 'vitest';

import type { BoxBaseProps } from './Box.base';
import { applyBelow, NO_CONTAINER, withContainer } from './box-below';

/** What a native box draws with once an entry holds: the props the entry names, and its own for the rest. */

const own = { wrap: false, direction: 'column', columns: 3, rows: [48], pr: 3 } as const satisfies BoxBaseProps;
const at200 = withContainer(NO_CONTAINER, 'k', 200);
const drawnWith = (entry: Partial<BoxBaseProps>) => {
  const { below: _below, ...drawn } = applyBelow<BoxBaseProps>({ ...own, below: { width: 300, ...entry } as BoxBaseProps['below'] }, at200).props;
  return drawn;
};

describe('a below entry that holds', () => {
  it.each([{ wrap: true }, { direction: 'row' }, { columns: 1 }, { rows: [96] }, { pr: 1 }] as const)('writes %o over the box, and leaves the rest', (entry) => {
    expect(drawnWith(entry)).toEqual({ ...own, ...entry });
  });
});
