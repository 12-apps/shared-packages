/**
 * A SORTABLE HEADER'S DIRECTION, IN A FORM A DEVICE READS.
 *
 * `aria-sort` sits on the column header, and only react-native-web forwards
 * it: a device's screen reader never hears it, so on a phone the direction a
 * column is sorted in reached nobody (FUT-7813 R1-C2). The press target's own
 * name carries it instead — "Ordenar por Nome, ordem crescente" — which
 * VoiceOver and TalkBack both read. Neutral on purpose: the native Table has
 * the same gap and adopts this helper next (FUT-8559).
 */

/** A column's sort direction; `null` or `undefined` is a sortable column not sorted now. */
export type SortDirection = 'asc' | 'desc' | null | undefined;

/** The three words for a sort state, in the caller's language. */
export interface SortStateWords {
  sortedAscending: string;
  sortedDescending: string;
  notSorted: string;
}

/** The web's `aria-sort` value for a direction. */
export function ariaSortOf(dir: SortDirection): 'none' | 'ascending' | 'descending' {
  if (!dir) return 'none';
  return dir === 'asc' ? 'ascending' : 'descending';
}

/** The word for a direction. */
export function sortStateWord(dir: SortDirection, words: SortStateWords): string {
  if (!dir) return words.notSorted;
  return dir === 'asc' ? words.sortedAscending : words.sortedDescending;
}

/** A sort control's accessible name with its direction after it: `"<name>, <state>"`. */
export function sortedLabel(name: string, dir: SortDirection, words: SortStateWords): string {
  return `${name}, ${sortStateWord(dir, words)}`;
}
