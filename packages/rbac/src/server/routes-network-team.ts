/**
 * The network team's routes (FUT-8305), mounted only when the host binds the
 * `network` and `levels` ports: the read by person or by place, the one-act
 * save of accesses, a store's read of the chain above it, and the network's
 * Papéis: its roles read and written where each lives (FUT-8315). Each
 * place's own guard is judged inside, per place, so the routes themselves ask
 * no single tenant permission.
 */
import { z } from 'zod';

import { foldApiError, messagesOf, ok, type RbacRoute, type RbacServerConfig } from './context';
import type { GrantGovernance } from './grant-governance';
import type { RbacGuards } from './guards';
import { createNetworkRole, deleteNetworkRole, readNetworkRoles, updateNetworkRole } from './network-roles';
import { readNetworkTeam } from './network-team-read';
import { planNetworkSave } from './network-team-save';
import { readStoreChain } from './store-chain-read';
import { networkTeamCtx, type NetworkTeamCtx } from './network-team-tree';
import { applyNetworkSave } from './network-team-write';
import type { RolesStore } from './roles-store';
import { parseBody, requireParam } from './wire';

const roleAtPlace = z.object({ place: z.string().min(1), role: z.string().min(1) }).strict();

const saveBody = z
  .object({
    validateOnly: z.boolean().optional(),
    people: z
      .array(
        z
          .object({
            userId: z.string().min(1),
            grant: z.array(roleAtPlace).default([]),
            revoke: z.array(roleAtPlace).default([]),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();

/**
 * A network role as the Papéis panel writes it: a store's own role names its
 * store, and only it does. The permissions are the catalog's.
 */
function networkRoleBody(permissions: readonly string[]) {
  return z
    .object({
      validateOnly: z.boolean().optional(),
      name: z.string().trim().min(1),
      description: z.string().trim().nullable(),
      permissions: z.array(z.enum(permissions as [string, ...string[]])),
      level: z.enum(['stores', 'management', 'store']),
      storeId: z.string().min(1).optional(),
    })
    .strict()
    .refine((body) => (body.level === 'store') === (body.storeId !== undefined), { path: ['storeId'] });
}

interface NetworkTeamRouteDeps<P extends string> {
  config: RbacServerConfig<P>;
  guards: RbacGuards<P>;
  governance: GrantGovernance;
  roles: RolesStore;
}

/** One request's network context; only asked for once both ports are known bound. */
type CtxOf = (locale?: string) => NetworkTeamCtx;

/** The routes, or none when the host bound no `network` (or no `levels`) port. */
export function networkTeamRoutes<P extends string>(deps: NetworkTeamRouteDeps<P>): RbacRoute[] {
  if (!deps.config.network || !deps.config.levels) return [];
  const ctxOf: CtxOf = (locale) => {
    const ctx = networkTeamCtx(deps.config, deps.guards, locale);
    if (!ctx) throw new Error('networkTeamRoutes: the network and levels ports are bound');
    return ctx;
  };
  return [...teamRoutes(deps, ctxOf), ...networkRolesRoutes(deps, ctxOf)];
}

/** The team read, the store's chain read, and the save of accesses. */
function teamRoutes<P extends string>(deps: NetworkTeamRouteDeps<P>, ctxOf: CtxOf): RbacRoute[] {
  return [
    {
      method: 'GET',
      path: '/network-team',
      async handle({ actor, query, locale }) {
        try {
          const view = query.view === 'place' ? 'place' : 'person';
          return ok(await readNetworkTeam(ctxOf(locale), actor, view));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
    {
      // FUT-8315: a store's Equipe and Papéis read the chain above it; null in no network.
      method: 'GET',
      path: '/store-chain',
      async handle({ actor, locale }) {
        try {
          return ok(await readStoreChain(ctxOf(locale), actor));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
    {
      method: 'POST',
      path: '/network-team/accesses',
      async handle({ actor, body, locale }) {
        try {
          const ctx = ctxOf(locale);
          const input = parseBody(saveBody, body, messagesOf(deps.config, locale));
          const plan = await planNetworkSave(ctx, actor, input);
          const userIds = [...new Set(input.people.map((person) => person.userId))];
          return ok(await applyNetworkSave(ctx, plan, { validateOnly: input.validateOnly === true, userIds }));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
  ];
}

/** The network's Papéis (FUT-8315): its roles read, created, edited and deleted. */
function networkRolesRoutes<P extends string>(deps: NetworkTeamRouteDeps<P>, ctxOf: CtxOf): RbacRoute[] {
  const roleBody = networkRoleBody(deps.config.catalog.permissions.list);
  const roleDeps = { governance: deps.governance, roles: deps.roles };
  return [
    {
      method: 'GET',
      path: '/network-roles',
      async handle({ actor, locale }) {
        try {
          return ok(await readNetworkRoles(ctxOf(locale), actor));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
    {
      method: 'POST',
      path: '/network-roles',
      async handle({ actor, body, locale }) {
        try {
          const input = parseBody(roleBody, body, messagesOf(deps.config, locale));
          return ok(await createNetworkRole(ctxOf(locale), roleDeps, actor, input));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
    {
      method: 'PATCH',
      path: '/network-roles/:id',
      async handle({ actor, params, body, locale }) {
        try {
          const messages = messagesOf(deps.config, locale);
          const id = requireParam(params, 'id', messages);
          const input = parseBody(roleBody, body, messages);
          return ok(await updateNetworkRole(ctxOf(locale), roleDeps, actor, id, input));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
    {
      method: 'DELETE',
      path: '/network-roles/:id',
      async handle({ actor, params, query, locale }) {
        try {
          const id = requireParam(params, 'id', messagesOf(deps.config, locale));
          return ok(await deleteNetworkRole(ctxOf(locale), roleDeps, actor, id, query.validateOnly === '1'));
        } catch (error) {
          return foldApiError(error);
        }
      },
    },
  ];
}
