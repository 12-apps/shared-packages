import { useState, type ComponentType, type JSX, type ReactNode } from "react";

import { Switch } from "@12-apps/ui/form/Switch";
import { Box } from "@12-apps/ui/layout/Box";
import { Text } from "@12-apps/ui/typography/Text";
import { useQueryClient } from "@tanstack/react-query";

import { CONSENTS_KEY, useAccountConsents } from "./account-consents";
import type { ConsentTransport } from "./transport";

/** `@12-apps/consent/account-setting`: the account's switches. */

export type { ConsentTransport } from "./transport";

export interface AccountConsentCopy {
  title: string;
  intro: string;
  /** The switch was not saved. */
  failed: string;
}

/** The host's settings card, as its other account settings wear it. No rule lives in it. */
export type ConsentCardSlot = ComponentType<{ title: string; intro: string; testId: string; children: ReactNode }>;

/**
 * One switch per store where the shopper has a consent row (a revoked one too,
 * so it can be turned back on while that store still asks). Off is one tap, at
 * any time, whatever the store's gate says. Drawn only when there is a row:
 * nobody is asked here.
 */
export function MarketingConsentSetting({ copy, transport, Card }: {
  copy: AccountConsentCopy;
  transport: ConsentTransport;
  Card: ConsentCardSlot;
}): JSX.Element | null {
  const consents = useAccountConsents(transport);
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const rows = consents.data ?? [];
  if (rows.length === 0) return null;
  const toggle = (tenantSlug: string, granted: boolean): void => {
    setFailed(false);
    setPending(tenantSlug);
    transport.request(`${transport.basePath}/marketing-consents`, { method: "PUT", body: { tenantSlug, granted } }).then(
      () => void queryClient.invalidateQueries({ queryKey: CONSENTS_KEY }).finally(() => setPending(null)),
      () => {
        setPending(null);
        setFailed(true);
      },
    );
  };
  return (
    <Card title={copy.title} intro={copy.intro} testId="account-marketing-consents">
      <Box direction="column" gap={1}>
        {rows.map((row) => (
          <Switch
            key={row.tenantSlug}
            color="primary"
            label={row.storeName}
            checked={row.granted}
            disabled={pending === row.tenantSlug}
            onChange={(_, checked) => toggle(row.tenantSlug, checked)}
            data-testid={`account-marketing-consent-${row.tenantSlug}`}
          />
        ))}
        {failed ? <Text variant="body" color="danger" role="alert">{copy.failed}</Text> : null}
      </Box>
    </Card>
  );
}
