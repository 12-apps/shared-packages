import type { TokenSigner } from "./token";

/**
 * The sign-up's consent box: the tick travels WITH the sign-up press and lands
 * only on the account that press creates.
 *
 * Pressing a way in on /signup posts the box's state beside the terms consent
 * (`PUT /marketing-consents/signup`). Ticked, it plants a
 * server-signed, httpOnly cookie naming the store, alive ten minutes like the
 * terms cookie; unticked, it CLEARS any such cookie, so an earlier abandoned
 * tick on a shared device can never reach the next person's account. The
 * cookie is consumed where the host creates the account, by OAuth or by a
 * password sign-up, and only there: a returning account signing in never takes it. Nothing waits
 * in the browser, and no other account can pick it up.
 */

export const SIGNUP_MARKETING_COOKIE = "signup_marketing";

/** One sign-up round trip. */
export const SIGNUP_MARKETING_TTL_MS = 10 * 60_000;

/** What applying a tick asks of the host. */
export interface SignupTickPorts {
  signer: TokenSigner;
  /** This request's cookies. */
  cookies(): Promise<{ get(name: string): { value: string } | undefined; delete(name: string): unknown }>;
  /** Does this store ask for marketing consent? */
  gateOn(clientId: string): Promise<boolean>;
  grant(act: { userId: string; clientId: string; source: "SIGNUP"; now: Date }): Promise<unknown>;
  /** The tick was not recorded; the sign-up stands. */
  onFailure(error: unknown): void;
}

/** `<clientId>.<expiresAtMs>.<mac>`. */
export function signSignupTick(signer: TokenSigner, clientId: string, nowMs: number): string {
  return signer.sign(`${clientId}.${nowMs + SIGNUP_MARKETING_TTL_MS}`);
}

/** The store a genuine, unexpired cookie names, or null. */
function readSignupTick(signer: TokenSigner, token: string | undefined, nowMs: number): string | null {
  const parts = token?.split(".") ?? [];
  if (parts.length !== 3) return null;
  const [clientId, expires, signature] = parts as [string, string, string];
  if (!signer.genuine(`${clientId}.${expires}`, signature)) return null;
  return Number(expires) > nowMs ? clientId : null;
}

/**
 * Called by the code that has just CREATED an account from a sign-up press:
 * grant the store the cookie names (source SIGNUP) to that account, then drop
 * the cookie. Never fails the sign-up.
 */
export async function applySignupTick(ports: SignupTickPorts, userId: string | null, now: Date = new Date()): Promise<void> {
  try {
    const jar = await ports.cookies();
    const clientId = readSignupTick(ports.signer, jar.get(SIGNUP_MARKETING_COOKIE)?.value, now.getTime());
    if (!clientId) return;
    try {
      jar.delete(SIGNUP_MARKETING_COOKIE);
    } catch {
      // Cookie mutation is not available in every context; it expires anyway.
    }
    if (userId && (await ports.gateOn(clientId))) await ports.grant({ userId, clientId, source: "SIGNUP", now });
  } catch (error) {
    ports.onFailure(error);
  }
}
