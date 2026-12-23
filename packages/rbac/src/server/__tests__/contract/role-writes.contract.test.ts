/**
 * FUT-8301 integration contract, WRITE side (R1 code review, carried to
 * FUT-8306): role writes through the package's own routes with the `levels`
 * port bound — a writer never saves a role above its level ceiling, never
 * changes a role above its place, never takes a network name, and never
 * archives a held role. Loads on main (no import of a FUT-8301 file); there the
 * NEW cases fail by assertion.
 */
import { describe, expect, it } from 'vitest';

import type { RbacRequest, RbacResponse } from '../../context';
import * as ptBR from '../../pt-BR';
import { enrolMember, seedRole } from '../fake-db';
import { createTestHost, memberActor, type TestHost } from '../server-fixtures';

import { scopeParent, stateChainDb, type StateChain } from './state-chain-db';

const LEVEL_COPY = (ptBR as Record<string, unknown>).PT_BR_RBAC_LEVEL_MESSAGES;

async function world(): Promise<{ h: TestHost; chain: StateChain }> {
  let chain: StateChain | null = null;
  const h = createTestHost({
    scopeParent,
    warmScope: () => Promise.resolve(),
    levels: {
      db: () => Promise.resolve(chain!.db),
      messages: LEVEL_COPY,
      pendingInvites: () => Promise.resolve([]),
    },
  } as never);
  chain = stateChainDb(h.state);
  for (const place of ['R', 'G', 'S1', 'S2', 'Z']) {
    await h.api.seedTenantRoles(place);
    enrolMember(h.state, place, `dir-${place}`, 'DIRECTOR');
  }
  return { h, chain };
}

function call(h: TestHost, method: string, path: string, request: Partial<RbacRequest> & { actor: RbacRequest['actor'] }): Promise<RbacResponse> {
  const found = h.api.routes.find((r) => r.method === method && r.path === path);
  if (!found) throw new Error(`No route ${method} ${path}`);
  return found.handle({ params: {}, query: {}, ...request });
}

const at = (place: string) => memberActor(place, `dir-${place}`);
const createdId = (response: RbacResponse): string => (response.body as { data: { id: string } }).data.id;
const body = (name: string, level?: string) => ({ name, permissions: ['titles:read:all'], ...(level ? { level } : {}) });

describe('the level ceiling of the writer', () => {
  it('NEW: a store writer cannot save a role at every_store or management (403)', async () => {
    const { h } = await world();
    for (const level of ['every_store', 'management']) {
      const response = await call(h, 'POST', '/roles', { actor: at('S1'), body: body(`Papel ${level}`, level) });
      expect(response.status).toBe(403);
    }
  });

  it('NEW: a store writer with no level saves one_store, never the broader default', async () => {
    const { h, chain } = await world();
    const response = await call(h, 'POST', '/roles', { actor: at('S1'), body: body('Caixa da casa') });
    expect(response.status).toBe(200);
    expect(chain.levels.get(createdId(response))).toBe('one_store');
  });

  it('NEW: a store writer may save one_store explicitly', async () => {
    const { h, chain } = await world();
    const response = await call(h, 'POST', '/roles', { actor: at('S1'), body: body('Caixa da casa', 'one_store') });
    expect(response.status).toBe(200);
    expect(chain.levels.get(createdId(response))).toBe('one_store');
  });

  it('NEW: the network root saves every_store and management as asked', async () => {
    const { h, chain } = await world();
    for (const level of ['every_store', 'management']) {
      const response = await call(h, 'POST', '/roles', { actor: at('R'), body: body(`Rede ${level}`, level) });
      expect(response.status).toBe(200);
      expect(chain.levels.get(createdId(response))).toBe(level);
    }
  });

  it('NEW: a store writer cannot raise its own role to every_store on update (403), and the level stays', async () => {
    const { h, chain } = await world();
    const id = createdId(await call(h, 'POST', '/roles', { actor: at('S1'), body: body('Caixa da casa') }));
    const response = await call(h, 'PATCH', '/roles/:id', { actor: at('S1'), params: { id }, body: body('Caixa da casa', 'every_store') });
    expect(response.status).toBe(403);
    expect(chain.levels.get(id)).toBe('one_store');
  });

  it('GUARD: a standalone store writes as before (no level asked, 200)', async () => {
    const { h } = await world();
    const response = await call(h, 'POST', '/roles', { actor: at('Z'), body: body('Voluntário') });
    expect(response.status).toBe(200);
  });
});

describe('a role above the place is not the place’s to change', () => {
  it("NEW: a store cannot edit or archive its network's root role (403, not 'not found')", async () => {
    const { h } = await world();
    const id = seedRole(h.state, { clientId: 'R', name: 'Sommelier', permissions: ['titles:read:all'] });
    const edit = await call(h, 'PATCH', '/roles/:id', { actor: at('S1'), params: { id }, body: body('Sommelier') });
    const archive = await call(h, 'DELETE', '/roles/:id', { actor: at('S1'), params: { id } });
    expect(edit.status).toBe(403);
    expect(archive.status).toBe(403);
    expect(h.state.roles.find((r) => r.id === id)?.archivedAt ?? null).toBeNull();
  });

  it("GUARD: another network's role is not found from here", async () => {
    const { h } = await world();
    const id = seedRole(h.state, { clientId: 'Q', name: 'Sommelier', permissions: ['titles:read:all'] });
    const edit = await call(h, 'PATCH', '/roles/:id', { actor: at('S1'), params: { id }, body: body('Sommelier') });
    expect([403, 404]).toContain(edit.status);
    expect(h.state.roles.find((r) => r.id === id)?.name).toBe('Sommelier');
  });
});

describe('names across the chain (R-P4)', () => {
  it("NEW: the root cannot take a name a store below already holds, in any case (409)", async () => {
    const { h } = await world();
    seedRole(h.state, { clientId: 'S1', name: 'Caixa da casa', permissions: ['titles:read:all'] });
    const response = await call(h, 'POST', '/roles', { actor: at('R'), body: body('CAIXA DA CASA', 'every_store') });
    expect(response.status).toBe(409);
  });

  it("NEW: a store cannot take a name its root holds (409)", async () => {
    const { h } = await world();
    seedRole(h.state, { clientId: 'R', name: 'Sommelier', permissions: ['titles:read:all'] });
    const response = await call(h, 'POST', '/roles', { actor: at('S1'), body: body('sommelier') });
    expect(response.status).toBe(409);
  });
});

describe('a held role is not archived (C-P5)', () => {
  it('NEW: archiving a root role a store member holds is refused (409) and the role stays live', async () => {
    const { h } = await world();
    const id = createdId(await call(h, 'POST', '/roles', { actor: at('R'), body: body('Sommelier', 'every_store') }));
    const membershipId = enrolMember(h.state, 'S1', 'bia', '__none__', { active: true });
    h.state.membershipRoles.push({ id: `mr-${membershipId}`, membershipId, roleId: id });
    const response = await call(h, 'DELETE', '/roles/:id', { actor: at('R'), params: { id } });
    expect(response.status).toBe(409);
    expect(h.state.roles.find((r) => r.id === id)?.archivedAt ?? null).toBeNull();
  });
});

describe('the level is never left broader than asked', () => {
  it('FINDING R1-code-2: when the level write fails, no live role is left at the default every_store', async () => {
    const { h, chain } = await world();
    (chain.db.role as { updateMany: unknown }).updateMany = () => Promise.reject(new Error('connection lost'));
    const response = await call(h, 'POST', '/roles', { actor: at('R'), body: body('Gerente regional', 'management') }).catch(
      () => null,
    );
    expect(response?.status ?? 500).not.toBe(200);
    const live = h.state.roles.filter((r) => r.name === 'Gerente regional' && r.archivedAt === null);
    // Either no row, or a row whose stored level is the one asked.
    expect(live.every((r) => chain.levels.get(r.id) === 'management')).toBe(true);
  });
});
