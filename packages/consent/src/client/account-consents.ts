import { useQuery, type UseQueryResult } from "@tanstack/react-query";

import type { ConsentTransport } from "./transport";

/** One row of the buyer's list (`GET /marketing-consents`). */
export interface AccountConsent {
  tenantSlug: string;
  storeName: string;
  granted: boolean;
}

export const CONSENTS_KEY = ["storefront", "marketing-consents"] as const;

export function useAccountConsents({ request, basePath }: ConsentTransport, enabled = true): UseQueryResult<AccountConsent[]> {
  return useQuery({
    queryKey: CONSENTS_KEY,
    enabled,
    // Anything that is not the list (a signed-out envelope, a stubbed request) reads as none: the account never breaks on it.
    queryFn: async () => {
      const rows = await request<unknown>(`${basePath}/marketing-consents`);
      return Array.isArray(rows) ? (rows as AccountConsent[]) : [];
    },
  });
}
