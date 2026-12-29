import type { UiLabels } from '../labels';

export const EN_US_TABLE_LABELS: UiLabels['table'] = {
  sortBy: (header) => `Sort by ${header}`,
  selectRow: (rowNumber) => `select row ${rowNumber}`,
  selectAllRows: "select all",
  sortedAscending: "sorted ascending",
  sortedDescending: "sorted descending",
  notSorted: "not sorted",
  columnMenu: "Show or hide columns",
};
