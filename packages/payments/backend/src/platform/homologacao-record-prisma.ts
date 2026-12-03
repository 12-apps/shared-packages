import type {
  HomologationRecordStore,
  PlatformHomologationRecord,
  PlatformHomologationStatus,
} from './homologacao-record';

/**
 * Prisma adapter for the homologação outcome record (FUT-572), duck-typed on
 * the delegate like every other Prisma store in this package — it must never
 * import a generated client. The host passes `prisma.platformHomologation`,
 * cast to {@link HomologationRecordDelegate} where it builds the service.
 */

/**
 * The row shape the store reads and writes. The package ships no model for it:
 * the host owns the table, which needs a unique `provider` key plus exactly
 * these columns (`status`, `protocol`, `notes`, `submittedAt`, `decidedAt`,
 * `updatedBy`, and an auto-set `updatedAt`).
 */
interface HomologationRow {
  provider: string;
  status: string;
  protocol: string | null;
  notes: string | null;
  submittedAt: Date | null;
  decidedAt: Date | null;
  updatedBy: string | null;
  updatedAt: Date;
}

/** The record's fields as written: everything but the key. */
type HomologationFields = Omit<PlatformHomologationRecord, 'provider'>;

/** The host's record table, as much of it as the store reads and writes. */
export interface HomologationRecordDelegate {
  findUnique(args: { where: { provider: string } }): Promise<HomologationRow | null>;
  upsert(args: {
    where: { provider: string };
    create: PlatformHomologationRecord;
    update: HomologationFields;
  }): Promise<HomologationRow>;
}

/** Only the record's own columns: a row may carry more (an id, createdAt). */
function toRecord(row: HomologationRow): PlatformHomologationRecord {
  return {
    provider: row.provider,
    status: row.status as PlatformHomologationStatus,
    protocol: row.protocol,
    notes: row.notes,
    submittedAt: row.submittedAt,
    decidedAt: row.decidedAt,
    updatedBy: row.updatedBy,
    updatedAt: row.updatedAt,
  };
}

/** One row per provider: `get` by the key, `save` upserts the whole record. */
export function createPrismaHomologationRecordStore(
  delegate: HomologationRecordDelegate,
): HomologationRecordStore {
  return {
    async get(provider) {
      const row = await delegate.findUnique({ where: { provider } });
      return row ? toRecord(row) : null;
    },
    async save(record) {
      const { provider, ...fields } = record;
      const row = await delegate.upsert({
        where: { provider },
        create: { provider, ...fields },
        update: fields,
      });
      return toRecord(row);
    },
  };
}
