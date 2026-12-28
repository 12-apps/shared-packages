/**
 * FUT-8305 network team contract, owner roles (NT12): the chain follows the
 * store's rules exactly, no wider.
 *
 * - Nobody gives an owner role through the package, at any level, owner or
 *   not (a store refuses it in validateGrant's checkOwnerProtected, with
 *   `governance.ownerProtected`).
 * - Taking an owner role off at a store runs the store's own ownership rules
 *   (assertOwnershipMayMove): only a counted owner of that store or the
 *   platform, and never the last one.
 * - At the network root, R-Q7 keeps the last owner (NT8).
 */
import { describe, expect, it } from 'vitest';

import { DEMO_CATALOG } from '../../../__tests__/demo-catalog';
import * as ptBR from '../../pt-BR';
import { enrolMember } from '../fake-db';
import { memberActor, superActor } from '../server-fixtures';

import { problemsOf, save, say, world, type World } from './network-team-world';

const COPY = ptBR.PT_BR_RBAC_MESSAGES;
const PROTECTED = COPY.governance.ownerProtected;
const PLACES = ['R', 'G', 'S1'];
const giveDirectorEverywhere = [{ userId: 'bia', grant: PLACES.map((place) => ({ place, role: 'DIRECTOR' })) }];
const refusedEverywhere = PLACES.map((_, i) => ({ path: `people.0.grant.${i}`, message: PROTECTED }));

const writesOf = ({ h }: World) => ({
  assignments: h.state.roleAssignments.length,
  links: h.state.membershipRoles.length,
  memberships: h.state.memberships.length,
});

/** S1 gets its own catalog roles, and `sd` owns S1 (DIRECTOR linked at S1). */
async function withStoreOwner(): Promise<World> {
  const seeded = await world();
  await seeded.h.api.seedTenantRoles('S1');
  for (const [id, name] of [['sd', 'Davi Loja'], ['sd2', 'Rui Loja']] as const) {
    seeded.h.directory.set(id, { id, email: `${id}@rede.test`, name, image: null });
  }
  enrolMember(seeded.h.state, 'S1', 'sd', 'DIRECTOR');
  return seeded;
}

/** `userId` under a preview whose ceiling holds every permission: only the preview itself differs. */
const previewing = (userId: string) => ({ ...memberActor('S1', userId), permissionCeiling: new Set<string>(DEMO_CATALOG.ids) });
type By = string | ReturnType<typeof previewing>;

const takeSd = ({ h }: World, by: By) => save(h, by, [{ userId: 'sd', revoke: [{ place: 'S1', role: 'DIRECTOR' }] }]);

describe('NT12 owner roles follow the store: nobody gives one', () => {
  it('the network owner cannot give an owner role at the root, a group or a store, and nothing is written', async () => {
    const w = await world();
    const before = writesOf(w);
    const response = await save(w.h, 'own', giveDirectorEverywhere);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual(refusedEverywhere);
    expect(writesOf(w)).toEqual(before);
  });

  it('a non-owner holding every other permission cannot give one at any level', async () => {
    const w = await world();
    const owned = new Set<string>(DEMO_CATALOG.governance.ownerPermissions);
    w.role('R', 'Quase tudo', 'every_store', DEMO_CATALOG.ids.filter((p) => !owned.has(p)));
    w.orgGrant('ana', 'Quase tudo', 'R');
    const response = await save(w.h, 'ana', giveDirectorEverywhere);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual(refusedEverywhere);
  });

  it('the platform cannot give one through the network team either', async () => {
    const w = await world();
    const response = await save(w.h, superActor('S1'), giveDirectorEverywhere);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual(refusedEverywhere);
  });

  it('an owner of a group below cannot give the owner role at the root, nor take the root owner off', async () => {
    const w = await world();
    w.orgGrant('gd', 'DIRECTOR', 'G');
    const give = await save(w.h, 'gd', [{ userId: 'bia', grant: [{ place: 'R', role: 'DIRECTOR' }] }]);
    expect(give.status).toBe(422);
    expect(problemsOf(give)).toEqual([{ path: 'people.0.grant.0', message: PROTECTED }]);
    const take = await save(w.h, 'gd', [{ userId: 'own', revoke: [{ place: 'R', role: 'DIRECTOR' }] }]);
    expect(take.status).toBe(422);
    expect(problemsOf(take)).toEqual([{ path: 'people.0.revoke.0', message: say('placeNotReached', 'Rede') }]);
    await expect(w.holds('own', 'org:R')).resolves.toBe(true);
  });

  it('an owner of a store below cannot give the owner role at the root', async () => {
    const w = await withStoreOwner();
    const response = await save(w.h, 'sd', [{ userId: 'bia', grant: [{ place: 'R', role: 'DIRECTOR' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.grant.0', message: PROTECTED }]);
  });
});

describe('NT12 taking an owner role off a store runs the store rules', () => {
  it('the network owner, not counted as an owner of S1, is refused as a store refuses (403)', async () => {
    const w = await withStoreOwner();
    const response = await takeSd(w, 'own');
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: COPY.onlyOwnerRemovesOwner });
    await expect(w.holds('sd', 'S1', 'budget:manage')).resolves.toBe(true);
  });

  it('the last owner of S1 cannot be taken off (409), and nothing changes', async () => {
    const w = await withStoreOwner();
    const before = writesOf(w);
    const response = await takeSd(w, 'sd');
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: COPY.lastOwner });
    expect(writesOf(w)).toEqual(before);
  });

  it('a second counted owner of S1 may take the first off', async () => {
    const w = await withStoreOwner();
    enrolMember(w.h.state, 'S1', 'sd2', 'DIRECTOR');
    const response = await takeSd(w, 'sd2');
    expect(response.status).toBe(200);
    await expect(w.holds('sd', 'S1', 'budget:manage')).resolves.toBe(false);
  });
});

describe('NT12 R1: the owner paths a preview and a batch cannot bend', () => {
  it('R1-code-2 the network owner previewing a lower tier is no owner at a group: taking its owner off is refused', async () => {
    const w = await world();
    w.orgGrant('gm', 'DIRECTOR', 'G');
    const response = await save(w.h, previewing('own'), [{ userId: 'gm', revoke: [{ place: 'G', role: 'DIRECTOR' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([{ path: 'people.0.revoke.0', message: say('ownerOnly', 'Direção') }]);
    await expect(w.holds('gm', 'org:G', 'budget:manage')).resolves.toBe(true);
  });

  it('R1-code-3 one save taking both owners off S1 is refused (409): the second sees the first gone', async () => {
    const w = await withStoreOwner();
    enrolMember(w.h.state, 'S1', 'sd2', 'DIRECTOR');
    const before = writesOf(w);
    const response = await save(w.h, superActor('S1'), [
      { userId: 'sd2', revoke: [{ place: 'S1', role: 'DIRECTOR' }] },
      { userId: 'sd', revoke: [{ place: 'S1', role: 'DIRECTOR' }] },
    ]);
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: COPY.lastOwner });
    expect(writesOf(w)).toEqual(before);
  });

  it('R1-code-4 a counted owner of S1 previewing a lower tier cannot take the other owner off (403)', async () => {
    const w = await withStoreOwner();
    enrolMember(w.h.state, 'S1', 'sd2', 'DIRECTOR');
    const before = writesOf(w);
    const response = await takeSd(w, previewing('sd2'));
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: COPY.onlyOwnerRemovesOwner });
    expect(writesOf(w)).toEqual(before);
  });
});

describe('FUT-9248 a check (validateOnly) runs the owner rules the save runs', () => {
  for (const isolation of [undefined, 'Serializable'] as const) {
    const label = isolation ?? 'no isolation';
    const inWorld = () => world(isolation ? { roleGrantsCheck: () => Promise.resolve(undefined), roleGrantsCheckIsolation: isolation } : {});

    it(`the network's last owner: the check answers the save's 409 and writes nothing (${label})`, async () => {
      const w = await inWorld();
      const before = writesOf(w);
      const response = await save(w.h, 'own', [{ userId: 'own', revoke: [{ place: 'R', role: 'DIRECTOR' }] }], true);
      expect(response.status).toBe(409);
      expect(response.body).toEqual({ error: say('lastNetworkOwner') });
      expect(writesOf(w)).toEqual(before);
      await expect(w.holds('own', 'org:R')).resolves.toBe(true);
    });

    it(`with a second network owner, the check answers 200 and the first still holds (${label})`, async () => {
      const w = await inWorld();
      w.orgGrant('bia', 'DIRECTOR', 'R');
      const response = await save(w.h, 'own', [{ userId: 'own', revoke: [{ place: 'R', role: 'DIRECTOR' }] }], true);
      expect(response.status).toBe(200);
      await expect(w.holds('own', 'org:R')).resolves.toBe(true);
      expect(w.h.audits).toEqual([]);
    });
  }

  it('a store’s last owner: the check answers the store’s 409 and writes nothing', async () => {
    const w = await withStoreOwner();
    const before = writesOf(w);
    const response = await save(w.h, 'sd', [{ userId: 'sd', revoke: [{ place: 'S1', role: 'DIRECTOR' }] }], true);
    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: COPY.lastOwner });
    expect(writesOf(w)).toEqual(before);
  });

  it('a writer not counted as the store’s owner: the check answers the store’s 403', async () => {
    const w = await withStoreOwner();
    const response = await save(w.h, 'own', [{ userId: 'sd', revoke: [{ place: 'S1', role: 'DIRECTOR' }] }], true);
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ error: COPY.onlyOwnerRemovesOwner });
    await expect(w.holds('sd', 'S1', 'budget:manage')).resolves.toBe(true);
  });
});

describe('FUT-9248 a refusal names a seeded role by its label, a store role by its name', () => {
  it('a seeded role given and taken at once is named by the label the roster shows', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [
      { userId: 'ana', grant: [{ place: 'S1', role: 'CLERK' }], revoke: [{ place: 'S1', role: 'CLERK' }] },
    ]);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.revoke.0', message: say('grantAndRevoke', 'Atendente de balcão') },
    ]);
  });

  it('a seeded role that is not at the place is named by its label too', async () => {
    const w = await world();
    const response = await save(w.h, 'own', [{ userId: 'ana', grant: [{ place: 'G', role: 'CLERK' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.grant.0', message: say('roleMissingHere', 'Atendente de balcão') },
    ]);
  });

  it('a seeded role with a permission the writer does not hold is named by its label too', async () => {
    const w = await world();
    const response = await save(w.h, 'gm', [{ userId: 'ana', grant: [{ place: 'G', role: 'CLERK' }] }]);
    expect(response.status).toBe(422);
    expect(problemsOf(response)).toEqual([
      { path: 'people.0.grant.0', message: say('roleNotHeld', 'Atendente de balcão') },
    ]);
  });
});
