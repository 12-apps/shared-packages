import { describe, expect, it, vi } from 'vitest';

import {
  createPrismaHomologationRecordStore,
  type HomologationRecordDelegate,
} from '../platform/homologacao-record-prisma';
import type { PlatformHomologationRecord } from '../platform/homologacao-record';

/**
 * The Prisma store behind the homologação record (FUT-572): the exact
 * findUnique/upsert a host's `platform_homologations` table receives, and the
 * row-to-record mapping that drops the columns a record does not carry.
 */

const RECORD: PlatformHomologationRecord = {
  provider: 'pagbank',
  status: 'SUBMITTED',
  protocol: 'TKT-1',
  notes: null,
  submittedAt: new Date('2026-08-01T10:00:00Z'),
  decidedAt: null,
  updatedBy: 'ops@example.com',
  updatedAt: new Date('2026-08-01T10:00:00Z'),
};

/** A row as Prisma returns it: the record's columns plus the table's own. */
const ROW = { ...RECORD, id: 'row-1', createdAt: new Date('2026-07-01T00:00:00Z') };

function fakeDelegate() {
  return {
    findUnique: vi.fn<HomologationRecordDelegate['findUnique']>(),
    upsert: vi.fn<HomologationRecordDelegate['upsert']>(),
  };
}

describe('createPrismaHomologationRecordStore', () => {
  it('reads one provider by its key and answers null for a provider never recorded', async () => {
    const delegate = fakeDelegate();
    delegate.findUnique.mockResolvedValue(null);

    await expect(createPrismaHomologationRecordStore(delegate).get('pagbank')).resolves.toBeNull();
    expect(delegate.findUnique).toHaveBeenCalledWith({ where: { provider: 'pagbank' } });
  });

  it('maps a stored row to the record, dropping the columns a record does not carry', async () => {
    const delegate = fakeDelegate();
    delegate.findUnique.mockResolvedValue(ROW);

    await expect(createPrismaHomologationRecordStore(delegate).get('pagbank')).resolves.toStrictEqual(RECORD);
  });

  it('upserts by provider, creating the whole record and updating every field but the key', async () => {
    const delegate = fakeDelegate();
    delegate.upsert.mockResolvedValue(ROW);

    const saved = await createPrismaHomologationRecordStore(delegate).save(RECORD);

    expect(delegate.upsert).toHaveBeenCalledWith({
      where: { provider: 'pagbank' },
      create: RECORD,
      update: {
        status: 'SUBMITTED',
        protocol: 'TKT-1',
        notes: null,
        submittedAt: RECORD.submittedAt,
        decidedAt: null,
        updatedBy: 'ops@example.com',
        updatedAt: RECORD.updatedAt,
      },
    });
    expect(saved).toStrictEqual(RECORD);
  });
});
