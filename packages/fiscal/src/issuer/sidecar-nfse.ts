/**
 * The NFS-e adapter over the fiscal service's `/nfse/*` routes. A factory of
 * its own, not a member of `Issuer`: every member of that port is a method a
 * host can wrap by key, and the NFS-e is a port of its own (`NfseIssuer`).
 * Same config, same classification and same retry rule as
 * `createSidecarIssuer`: a retried issue is settled by the DPS, so it resends
 * the IDENTICAL `dps`.
 */

import type { NfseCancelRequest, NfseIssueRequest, NfseLookupRequest } from "../sidecar/nfse-types";
import type { NfseIssuer } from "./port";
import { type SidecarIssuerConfig, sidecarConnection } from "./sidecar";

export function createSidecarNfseIssuer(config: SidecarIssuerConfig): NfseIssuer {
  const { call } = sidecarConnection(config);
  return {
    issue: ({ environment, signing, dps }) =>
      call("/nfse/issue", { environment, certificate: signing.certificate, dps } satisfies NfseIssueRequest),
    lookup: (lookup) =>
      call(
        "/nfse/lookup",
        (lookup.accessKey !== undefined
          ? { environment: lookup.environment, certificate: lookup.signing.certificate, accessKey: lookup.accessKey }
          : { environment: lookup.environment, certificate: lookup.signing.certificate, dpsId: lookup.dpsId }) satisfies NfseLookupRequest,
      ),
    cancel: ({ environment, signing, accessKey, reasonCode, reason }) =>
      call("/nfse/cancel", { environment, certificate: signing.certificate, accessKey, reasonCode, reason } satisfies NfseCancelRequest),
  };
}
