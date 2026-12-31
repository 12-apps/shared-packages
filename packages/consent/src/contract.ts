import { z } from "zod";

/** The buyer's account switch: grant or revoke at one store. */
export const accountConsentBody = z.strictObject({
  tenantSlug: z.string().min(1).max(200),
  granted: z.boolean(),
});

/** The sign-up box's state, sent with every sign-up press. */
export const signupTickBody = z.strictObject({
  /** The store the sign-up returns to; absent on the platform's own page (nothing to tick, only to clear). */
  tenantSlug: z.string().min(1).max(200).optional(),
  ticked: z.boolean(),
});

export const unsubscribeQuery = z.strictObject({ token: z.string().max(1000).optional() });

/** The page's JSON: the token, and the store it believes it names. */
export const unsubscribePageBody = z.strictObject({ token: z.string().min(1).max(1000), clientId: z.string().max(200).optional() });

/** The one-click's token, which the host moves from the query into a body. */
export const unsubscribeOneClickBody = z.strictObject({ token: z.string().min(1).max(1000) });
