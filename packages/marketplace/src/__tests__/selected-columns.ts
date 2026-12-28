import type { MarketplaceDb } from "../core/ports";

/**
 * A database that answers a `select` as Prisma does: only the columns named.
 * The test databases answer whole rows, so a column the engine reads and never
 * selected is there in a test and `undefined` in a host. Wrap one in this (the
 * harness's `selectedColumnsOnly`) to see what the host sees.
 */

type Row = Record<string, unknown>;
type Read = (args: unknown) => Promise<unknown>;

export interface TestStore {
  db: MarketplaceDb;
  transaction: <T>(fn: (tx: MarketplaceDb) => Promise<T>) => Promise<T>;
}

const READS = new Set<PropertyKey>(["findFirst", "findMany", "findUnique"]);

function narrowed(answer: unknown, args: unknown): unknown {
  const select = (args as { select?: Row } | undefined)?.select;
  if (!select || answer === null) return answer;
  const pick = (row: Row): Row => Object.fromEntries(Object.entries(row).filter(([column]) => select[column] === true));
  return Array.isArray(answer) ? answer.map(pick) : pick(answer as Row);
}

/** Both levels look the member up at each call: a suite may replace a table's method, or drop a table. */
const selecting = (db: MarketplaceDb): MarketplaceDb =>
  new Proxy(db, {
    get: (tables, name) => {
      const table: unknown = Reflect.get(tables, name);
      return typeof table === "object" && table !== null ? selectingTable(table) : table;
    },
  });

const selectingTable = (table: object): object =>
  new Proxy(table, {
    get: (target, name) => {
      const member: unknown = Reflect.get(target, name);
      if (typeof member !== "function") return member;
      const call = member.bind(target) as Read;
      return READS.has(name) ? async (args: unknown) => narrowed(await call(args), args) : call;
    },
  });

export function selectedColumnsOnly(store: TestStore): TestStore {
  return {
    db: selecting(store.db),
    transaction: (fn) => store.transaction((tx) => fn(selecting(tx))),
  };
}
