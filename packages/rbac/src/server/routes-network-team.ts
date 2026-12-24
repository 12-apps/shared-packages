/**
 * The network team's routes (FUT-8305), mounted only when the host binds the
 * `network` and `levels` ports: the read by person or by place, the one-act
 * save of accesses, and a store's read of the chain above it (FUT-8315). Each place's own guard is judged inside, per
 * place, so the routes themselves ask no single tenant permission.
 */
import { z } from 'zod';

import { foldApiError, messagesOf, ok, type RbacRoute, type RbacServerConfig } from './context';
import type { RbacGuards } from './guards';
import { readNetworkTeam } from './network-team-read';
import { planNetworkSave } from './network-team-save';
import { readStoreChain } from './store-chain-read';
import { networkTeamCtx } from './network-team-tree';
import { applyNetworkSave } from './network-team-write';
import { parseBody } from './wire';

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

interface NetworkTeamRouteDeps<P extends string> {
  config: RbacServerConfig<P>;
  guards: RbacGuards<P>;
}

/** The routes, or none when the host bound no `network` (or no `levels`) port. */
export function networkTeamRoutes<P extends string>(deps: NetworkTeamRouteDeps<P>): RbacRoute[] {
  if (!deps.config.network || !deps.config.levels) return [];
  const ctxOf = (locale?: string) => {
    const ctx = networkTeamCtx(deps.config, deps.guards, locale);
    if (!ctx) throw new Error('networkTeamRoutes: the network and levels ports are bound');
    return ctx;
  };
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
