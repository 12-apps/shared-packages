/**
 * The consent table and its ports, as a HOST fills them.
 *
 * `marketing_consents` comes out of the package's own tarball; what is the
 * host's is here: the audit table, the stores, and the two reads that answer
 * `ConsentReads` on the bare partial, which has no `client` relation. Reads and
 * writes run on the GENERATED Prisma client, as a real host's do, so the
 * package's raw SQL and its partial meet the table its migration made.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { PGlite } from '@electric-sql/pglite';
import type { ConsentReadPorts, ConsentReads, ConsentTx, ConsentWritePorts } from '@12-apps/consent';

import type { HarnessPrismaClient } from './prisma';

const MIGRATIONS_DIR = fileURLToPath(
  new URL('../node_modules/@12-apps/consent/prisma/migrations/', import.meta.url),
);

export interface HarnessConsentStore {
  id: string;
  slug: string;
  name: string;
  /** Does this store ask for marketing consent? */
  asks: boolean;
}

/** Two stores that ask, and one that never did. */
export const CONSENT_STORES: readonly HarnessConsentStore[] = [
  { id: 'consent-store-a', slug: 'store-a', name: 'Store A', asks: true },
  { id: 'consent-store-b', slug: 'store-b', name: 'Store B', asks: true },
  { id: 'consent-store-quiet', slug: 'store-quiet', name: 'Quiet store', asks: false },
];

export const consentStoreById = (id: string): HarnessConsentStore | undefined =>
  CONSENT_STORES.find((store) => store.id === id);

/** Apply the published migrations, and create the host's audit table beside them. */
export async function provisionConsent(pg: PGlite): Promise<void> {
  const names = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  if (names.length === 0) throw new Error(`No consent migrations at ${MIGRATIONS_DIR}`);
  for (const name of names) {
    await pg.exec(readFileSync(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf-8'));
  }
  await pg.exec(`
    CREATE TABLE IF NOT EXISTS harness_consent_audits (
      id SERIAL PRIMARY KEY,
      user_id TEXT NOT NULL,
      client_id TEXT NOT NULL,
      action TEXT NOT NULL,
      source TEXT NOT NULL,
      wording_version TEXT NOT NULL,
      user_agent TEXT
    );
  `);
}

/** Nobody has consented to anything: the state `/__harness/reset` goes back to. */
export async function reseedConsent(pg: PGlite): Promise<void> {
  await pg.exec('DELETE FROM marketing_consents; DELETE FROM harness_consent_audits;');
}

/** The slice of the generated client this host uses. */
interface ConsentPrisma extends ConsentTx {
  $transaction<T>(work: (tx: ConsentTx) => Promise<T>): Promise<T>;
  marketingConsent: {
    findFirst: ConsentReads['marketingConsent']['findFirst'];
    findMany(args: {
      where: { userId: string; channel: 'EMAIL' };
      orderBy: { updatedAt: 'desc' };
      select: { revokedAt: true; clientId: true };
    }): Promise<{ revokedAt: Date | null; clientId: string }[]>;
  };
}

export function consentWritePorts(client: HarnessPrismaClient): ConsentWritePorts<ConsentTx> {
  const prisma = client as unknown as ConsentPrisma;
  return {
    transaction: (work) => prisma.$transaction((tx) => work(tx)),
    audit: async (tx, row) => {
      await tx.$queryRaw`
        INSERT INTO harness_consent_audits (user_id, client_id, action, source, wording_version, user_agent)
        VALUES (${row.userId}, ${row.clientId}, ${row.action}, ${row.source}, ${row.wordingVersion}, ${row.userAgent})
        RETURNING id`;
    },
    wording: { grant: 'harness-wording-1', revoke: 'harness-withdrawal-1' },
  };
}

export function consentReadPorts(client: HarnessPrismaClient): ConsentReadPorts {
  const { marketingConsent } = client as unknown as ConsentPrisma;
  const reads: ConsentReads = {
    marketingConsent: {
      findFirst: (args) => marketingConsent.findFirst(args),
      findMany: async ({ where, orderBy }) => {
        const rows = await marketingConsent.findMany({
          where,
          orderBy,
          select: { revokedAt: true, clientId: true },
        });
        return rows.flatMap(({ revokedAt, clientId }) => {
          const store = consentStoreById(clientId);
          return store
            ? [{ revokedAt, client: { slug: store.slug, name: store.name, marketingConsentEnabled: store.asks } }]
            : [];
        });
      },
    },
  };
  return {
    reads: () => Promise.resolve(reads),
    gateOn: (clientId) => Promise.resolve(consentStoreById(clientId)?.asks ?? false),
  };
}
