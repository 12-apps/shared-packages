import type { ScopeConfig } from "./data-views-scopes.core";
import type { DataViewColumn, DataViewPersistence, DataViewQuery, FilterFieldConfig } from "./data-views-types";

/** The orders and the "backend" behind the bound-pill stories, web and native (FUT-8568). */

export interface OrderRow extends Record<string, unknown> {
  id: string;
  pedido: string;
  cliente: string;
  total: string;
  situacao: string;
  pagamento: string;
}

const order = (id: string, cliente: string, total: string, situacao: string, pagamento: string): OrderRow => ({
  id,
  pedido: id,
  cliente,
  total,
  situacao,
  pagamento,
});

const ORDERS: OrderRow[] = [
  order("B75A6858", "Ana Souza", "R$ 13,90", "wait", "aberto"),
  order("1D970689", "Bruno Lima", "R$ 42,00", "wait", "aberto"),
  order("0112CF89", "Carla Dias", "R$ 25,90", "prep", "pago"),
  order("89E40634", "Diego Reis", "R$ 18,50", "prep", "pago"),
  order("029B4E8E", "Elisa Prado", "R$ 61,00", "prep", "aberto"),
  order("E6DB89A5", "Fábio Nunes", "R$ 9,90", "done", "pago"),
  order("EBD68F9A", "Gabi Moura", "R$ 33,00", "done", "pago"),
  order("997E514F", "Hugo Alves", "R$ 27,40", "cancelled", "aberto"),
];

/** The first scope is "all": picking it is picking none. */
export const SCOPES: ScopeConfig[] = [
  { id: "all", label: "Todos" },
  { id: "wait", label: "Aguardando pgto" },
  { id: "prep", label: "Em preparo" },
  { id: "done", label: "Entregues" },
  { id: "cancelled", label: "Cancelados" },
];

/** The pill's own words (one order) beside the tabs' (many); the values are the scope ids. */
const SITUACAO: FilterFieldConfig<OrderRow> = {
  id: "situacao",
  label: "Situação",
  bindsScopes: true,
  options: [
    { value: "wait", label: "Aguardando pgto" },
    { value: "prep", label: "Em preparo" },
    { value: "done", label: "Entregue" },
    { value: "cancelled", label: "Cancelado" },
  ],
};

export const FIELDS: FilterFieldConfig<OrderRow>[] = [
  SITUACAO,
  {
    id: "pagamento",
    label: "Pagamento",
    options: [
      { value: "pago", label: "Pago" },
      { value: "aberto", label: "Em aberto" },
    ],
  },
];

/** A backoffice's bar: as many filters as leave the bound pill no spare room at 1280. */
export const BUSY_FIELDS: FilterFieldConfig<OrderRow>[] = [
  ...FIELDS,
  { id: "metodo", label: "Método", options: [{ value: "pix", label: "Pix" }, { value: "cartao", label: "Cartão" }] },
  { id: "canal", label: "Canal", options: [{ value: "loja", label: "Loja" }, { value: "mesa", label: "Mesa" }] },
  { id: "entrega", label: "Entrega", options: [{ value: "retirada", label: "Retirada" }, { value: "envio", label: "Envio" }] },
];

const situacaoLabel = (id: unknown): string => SITUACAO.options.find(({ value }) => value === id)?.label ?? String(id);

export const COLUMNS: DataViewColumn<OrderRow>[] = [
  { id: "pedido", header: "Pedido", accessor: "pedido", searchable: true },
  { id: "cliente", header: "Cliente", accessor: "cliente", searchable: true },
  { id: "situacao", header: "Situação", accessor: (row) => situacaoLabel(row.situacao) },
  { id: "total", header: "Total", accessor: "total" },
];

/** Persistence and routing are the host's; these stories have none. */
const done = (): Promise<{ ok: true }> => Promise.resolve({ ok: true });
export const PERSISTENCE: DataViewPersistence = { create: done, update: done, remove: done };

export const EMPTY_QUERY: DataViewQuery = { search: "", pills: {}, ranges: {}, sortBy: [], page: 1, pageSize: 25 };

interface OrdersAnswer {
  rows: OrderRow[];
  scopeCounts: Record<string, number>;
}

/** One query answered: the counts are taken over the filters BEFORE the scopes, so picking a tab moves none. */
export function answerOrders(query: DataViewQuery): OrdersAnswer {
  const term = query.search.trim().toLowerCase();
  const paid = query.pills.pagamento ?? [];
  const narrowed = ORDERS.filter(
    (row) =>
      (term === "" || `${row.pedido} ${row.cliente}`.toLowerCase().includes(term)) &&
      (paid.length === 0 || paid.includes(row.pagamento)),
  );
  const picked = query.scopes ?? [];
  const countOf = (id: string): number => narrowed.filter((row) => id === "all" || row.situacao === id).length;
  return {
    rows: picked.length === 0 ? narrowed : narrowed.filter((row) => picked.includes(row.situacao)),
    scopeCounts: Object.fromEntries(SCOPES.map(({ id }) => [id, countOf(id)])),
  };
}
