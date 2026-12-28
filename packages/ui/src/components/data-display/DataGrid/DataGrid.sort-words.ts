/**
 * The three sort-state words a native sort button says after its name
 * (FUT-7813 R1-C2). They are optional in `DataGridCopy`, so a host that builds
 * its own copy keeps compiling; a word it leaves out comes from the shipped
 * pack in the language the host's own `sortBy` speaks, and from the English
 * pack when it matches none, as the lib's other optional copy does.
 */
import type { DataGridCopy } from '../../../copy';
import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import type { SortStateWords } from '../../../platform/sort-a11y';
import { PT_BR_DATA_GRID_COPY } from '../../../pt-BR.data-display';

/** What the words are read from: a `DataGridCopy`, or any copy with its sort button and words (`TableLabels`). */
type SortWordsCopy = Pick<DataGridCopy, 'sortBy' | 'sortedAscending' | 'sortedDescending' | 'notSorted'>;

const PACKS: readonly Required<DataGridCopy>[] = [PT_BR_DATA_GRID_COPY, EN_US_DATA_GRID_COPY];

/** The shipped pack whose sort-button name the host's copy shares; English when none does. */
const packFor = (copy: SortWordsCopy): Required<DataGridCopy> => {
  const probe = copy.sortBy('');
  return PACKS.find(pack => pack.sortBy('') === probe) ?? EN_US_DATA_GRID_COPY;
};

/** The copy's own sort-state words, each one it leaves out taken from the pack in its language. */
export function sortWordsOf(copy: SortWordsCopy): SortStateWords {
  const { sortedAscending, sortedDescending, notSorted } = copy;
  if (sortedAscending !== undefined && sortedDescending !== undefined && notSorted !== undefined) {
    return { sortedAscending, sortedDescending, notSorted };
  }
  const pack = packFor(copy);
  return {
    sortedAscending: sortedAscending ?? pack.sortedAscending,
    sortedDescending: sortedDescending ?? pack.sortedDescending,
    notSorted: notSorted ?? pack.notSorted,
  };
}
