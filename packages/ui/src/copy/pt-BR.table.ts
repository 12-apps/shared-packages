import type { UiLabels } from './labels';

export const PT_BR_TABLE_LABELS: UiLabels['table'] = {
  sortBy: (header) => `Ordenar por ${header}`,
  selectRow: (rowNumber) => `Selecionar a linha ${rowNumber}`,
  selectAllRows: "Selecionar todas as linhas",
  columnMenu: "Mostrar ou ocultar colunas",
  sortedAscending: "ordem crescente",
  sortedDescending: "ordem decrescente",
  notSorted: "sem ordenação",
};
