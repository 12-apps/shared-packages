/* eslint-disable test-flakiness/no-database-operations, test-flakiness/no-test-isolation --
   the "database" is the in-memory fake in `fake-db.ts`, built fresh per case:
   there is no real database to isolate and no state that outlives a test. */
import { describe, expect, it } from 'vitest';

import { defineAuditVocabulary } from '../../core/vocabulary';
import { DEFAULT_MESSAGES } from '../config';
import { buildAuditWhere, createAuditStore } from '../store';
import { parseAuditLogQuery } from '../wire';

import { fakeAuditDb, ilikeContains } from './fake-db';

/**
 * `q` IS MATCHED AS TYPED (FUT-6758).
 *
 * `q` reaches the database as `contains` + `mode: 'insensitive'`, which Prisma
 * sends as `ILIKE '%' || $1 || '%'` without escaping the needle. Unescaped, `%`
 * and `_` are LIKE wildcards: `q=_` matched every row with a non-empty resource
 * id, the same page as no search at all. The fake emulates that ILIKE, so these
 * cases fail against an unescaped predicate exactly as Postgres did.
 */
const VOCABULARY = defineAuditVocabulary({
  actions: { 'lamp.relight': { label: 'Lamp relit' } },
  resources: { lamp: { label: 'Lamp', fields: ['lumens'] } },
});

const TENANT = 'service-northern';

const query = (q: string) => parseAuditLogQuery(VOCABULARY, { q }, DEFAULT_MESSAGES);

async function searchIds(q: string): Promise<string[]> {
  const fake = fakeAuditDb();
  fake.seed(
    ...[
      '3f2b9c1e-8a4d-4e2f-9b7a-1c5d6e7f8a90',
      'Till_2',
      'axb',
      'a_b',
      'fifty%off',
      'back\\slash',
    ].map((resourceId) => ({ clientId: TENANT, resourceId })),
  );
  const store = createAuditStore(() => Promise.resolve(fake.db));
  const page = await store.listPage(TENANT, query(q));
  return page.data.map((entry) => entry.resourceId).sort();
}

describe('the q search is literal', () => {
  it('escapes backslash, percent and underscore in the contains needle', () => {
    expect(buildAuditWhere(TENANT, query('a_b%')).resourceId).toEqual({
      contains: 'a\\_b\\%',
      mode: 'insensitive',
    });
    // Backslash first, or the escapes it adds would themselves be doubled.
    expect(buildAuditWhere(TENANT, query('x\\_')).resourceId).toEqual({
      contains: 'x\\\\\\_',
      mode: 'insensitive',
    });
  });

  it('matches `_` only in ids that contain an underscore', async () => {
    expect(await searchIds('_')).toEqual(['Till_2', 'a_b']);
  });

  it('matches `%` only in ids that contain a percent sign', async () => {
    expect(await searchIds('%')).toEqual(['fifty%off']);
  });

  it('no longer lets `_` stand for any one character', async () => {
    expect(await searchIds('a_b')).toEqual(['a_b']);
  });

  it('matches a backslash as a backslash', async () => {
    expect(await searchIds('k\\s')).toEqual(['back\\slash']);
  });

  it('still finds an id with an underscore, case-insensitively', async () => {
    expect(await searchIds('Till_2')).toEqual(['Till_2']);
    expect(await searchIds('till_2')).toEqual(['Till_2']);
  });

  it('keeps the exact resourceId filter a plain equality that wins over q', () => {
    const where = buildAuditWhere(
      TENANT,
      parseAuditLogQuery(VOCABULARY, { resourceId: 'a_b', q: '%' }, DEFAULT_MESSAGES),
    );
    expect(where.resourceId).toBe('a_b');
  });
});

describe('the fake ILIKE agrees with Postgres on raw needles', () => {
  it('reads `_` as one character, an emoji included', () => {
    expect(ilikeContains('a\u{1F600}b', 'a_b')).toBe(true);
  });

  it('reads a trailing lone backslash as escaping the closing `%`', () => {
    // Postgres runs `'%' || 'a\' || '%'`: ids ENDING in `a%`, never an error.
    expect(ilikeContains('xa%', 'a\\')).toBe(true);
    expect(ilikeContains('a\\', 'a\\')).toBe(false);
    expect(ilikeContains('a%b', 'a\\')).toBe(false);
  });
});
