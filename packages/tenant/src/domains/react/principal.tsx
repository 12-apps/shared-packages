/**
 * A pair's principal address: the choice, unless the edge decides it.
 */
import type { JSX } from 'react';

import { Box } from '@12-apps/ui/mui/Box';
import { Stack } from '@12-apps/ui/mui/Stack';
import { Text } from '@12-apps/ui/typography/Text';

import { usePhoneCopy, useDomainsScreen, type TenantDomainItem } from './context';
import { edgeDecidesPrincipal } from './edge';

/**
 * A pair's one-line choice of its principal address, the current one
 * selected. On a pending pair, and on an ACTIVE one too, with one line saying
 * the change applies at once: it flips the redirect, and tapping back undoes
 * it, so no confirmation.
 */
function PrincipalChoice({
  domain,
  busy,
  disabled,
  onPick,
}: {
  domain: TenantDomainItem;
  busy: boolean;
  disabled: boolean;
  onPick: (principal: 'root' | 'www') => void;
}): JSX.Element {
  const { copy, components } = useDomainsScreen();
  const { Segmented } = components;
  const pair = copy.pair;
  const phone = usePhoneCopy();
  const active = domain.status === 'ACTIVE';
  // Said only while the pair answers here: with its DNS elsewhere, no request reaches the redirect yet.
  const saysAtOnce = active && domain.dnsPointsHere !== false;
  return (
    <Stack spacing={0.75} sx={{ maxWidth: '35rem' }} data-testid={active ? 'domain-principal-active' : undefined}>
      <Text variant="caption" size="xs" as="span">
        {pair.principalQuestion}
      </Text>
      {/* A long name breaks INSIDE its part rather than running over the other
          part and out of the card: overflow-wrap is inherited, so it reaches the
          host's widget without styling its insides, and the options keep their
          one row (one question, one line). A short name never breaks. */}
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }} data-testid="domain-principal-box">
        <Segmented
          label={pair.principalQuestion}
          value={domain.principal}
          options={[
            { value: 'root', label: phone ? pair.principalRootPhone : domain.hostname },
            { value: 'www', label: phone ? pair.principalWwwPhone : (domain.wwwHostname ?? '') },
          ]}
          disabled={disabled}
          busy={busy}
          dataTestId="domain-principal"
          onPick={onPick}
        />
      </Box>
      {saysAtOnce ? (
        <Text variant="caption" size="xs" as="span" data-testid="domain-principal-change">
          {pair.principalChangeActive}
        </Text>
      ) : null}
    </Stack>
  );
}

/** A pair's principal choice, unless the edge decides it. */
export function RowPrincipal({
  domain,
  busy,
  disabled,
  onPick,
}: {
  domain: TenantDomainItem;
  busy: boolean;
  disabled: boolean;
  onPick: (principal: 'root' | 'www') => void;
}): JSX.Element | null {
  if (domain.wwwHostname === null || edgeDecidesPrincipal(domain)) return null;
  return <PrincipalChoice domain={domain} busy={busy} disabled={disabled} onPick={onPick} />;
}
