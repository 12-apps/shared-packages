/**
 * A pair whose `www.` goes through an edge: when the edge decides its
 * principal address, and the line that promises it while the pair is pending.
 */
import type { JSX } from 'react';

import { Text } from '@12-apps/ui/typography/Text';

import { useDomainsScreen, type TenantDomainItem } from './context';

/**
 * A pair whose `www.` the host serves through an edge: its pointing record is a
 * CNAME (`dnsRecords.pointing`, built by the host).
 */
function servedThroughEdge(domain: TenantDomainItem): boolean {
  return domain.wwwHostname !== null && domain.dnsRecords.pointing.some((record) => record.type === 'CNAME' && record.fqdn === domain.wwwHostname);
}

/** Did the pair's `www.` itself point here at the last check? Without per-name answers, only a folded `true` says so. */
function wwwPointsHere(domain: TenantDomainItem): boolean {
  const www = domain.names?.find((name) => name.hostname === domain.wwwHostname);
  return www === undefined ? domain.dnsPointsHere === true : www.dnsPointsHere === true;
}

/**
 * The edge decides the principal: an edge pair whose `www.` points here. Its
 * root only redirects to `www.`, so the host answers `www.` and there is no
 * choice to offer. Until that `www.` points here the stored choice is what is
 * served, so it stays offered, exactly as without the edge.
 */
export function edgeDecidesPrincipal(domain: TenantDomainItem): boolean {
  return servedThroughEdge(domain) && wwwPointsHere(domain);
}

/**
 * The one line that says an edge pair's `www.` will be the main address once
 * both names point here, only while the pair is PENDING: a verify is what
 * checks the names again, so there the promise comes true. Under the choice
 * while the `www.` does not point here yet, in its place once it does. Never
 * on an ACTIVE pair: nothing checks it again, so the line would promise what
 * does not happen, beside an answers line saying where it answers now. Not
 * when the host's pack leaves the optional key out.
 */
export function EdgePrincipalLine({ domain, pending }: { domain: TenantDomainItem; pending: boolean }): JSX.Element | null {
  const { copy } = useDomainsScreen();
  const say = copy.pair.edgePrincipalPending;
  if (!pending || say === undefined || domain.wwwHostname === null || !servedThroughEdge(domain)) return null;
  return (
    <Text variant="caption" size="xs" as="span" style={{ overflowWrap: 'anywhere' }} data-testid="domain-principal-edge">
      {say(domain.wwwHostname)}
    </Text>
  );
}
