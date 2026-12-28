/** What the SQL store's modules share: the host's client, a row read, the hold on a CNPJ, and a constraint recognised in an error. */

import { issuerChanged } from "./issuer-change";
import type { Row } from "./sql-rows";

/** The two raw-SQL methods of a Prisma client (or of its transaction client). */
export interface FiscalSqlClient {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
}

/** A Prisma client: the raw-SQL methods and an interactive transaction. */
export interface FiscalPrismaClient extends FiscalSqlClient {
  $transaction<T>(run: (tx: FiscalSqlClient) => Promise<T>): Promise<T>;
}

export const rows = (client: FiscalSqlClient, query: string, ...values: unknown[]) => client.$queryRawUnsafe<Row[]>(query, ...values);

/** A unique-index or CHECK violation, recognised by its constraint's name in whatever error the client raised. */
export function violates(error: unknown, constraint: string): boolean {
  const text = error instanceof Error ? `${error.message} ${JSON.stringify((error as { meta?: unknown }).meta ?? "")}` : String(error);
  return text.includes(constraint);
}

/** Keep the owner's CNPJ as it is until this transaction ends; refuse a write made for another. No profile: nothing to hold. */
export async function holdIssuer(tx: FiscalSqlClient, ownerId: string, issuerCnpj: string): Promise<void> {
  const [row] = await rows(tx, `SELECT "cnpj" FROM "fiscal_emitter_profiles" WHERE "owner_id" = $1 FOR SHARE`, ownerId);
  if (row !== undefined && row["cnpj"] !== issuerCnpj) throw issuerChanged(ownerId);
}
