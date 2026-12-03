/**
 * The integration-log port's two host-facing conveniences (FUT-572): the
 * recorder may be handed in as a GETTER, and every record that names an
 * `order` is stamped with its `payment`. Split from `exchange-log.ts`, which
 * re-exports both.
 */

import type { ExchangeCapture, ExchangeMeta, PaymentsIntegrationLog } from './exchange-log';
import { baseReference } from './reference';

/**
 * What a host hands in: the recorder itself, or a getter for it — the host's
 * process recorder, built on first use, passed as the function
 * (`withIntegrationLog(providers, integrationRecorder)`). A getter is called
 * per record, so nothing is built before the first exchange.
 */
export type PaymentsIntegrationLogSource = PaymentsIntegrationLog | (() => PaymentsIntegrationLog);

export function resolveLog(source: PaymentsIntegrationLogSource): PaymentsIntegrationLog {
  return typeof source === 'function' ? source() : source;
}

/**
 * The record's ids, with `payment` = the payable's handle ({@link baseReference})
 * of the `order` they name, unless they already carry one. The package records
 * a charge's REFERENCE as `order`, and that is `<handle>--<n>` from the second
 * attempt on, so a failover walk would otherwise be several timelines; with
 * `payment`, one query (kind `payment`, value the pedido id) returns the walk,
 * the probes, the webhook back and the refreshes.
 */
export function withPaymentCorrelation(correlation: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  const order = correlation['order'];
  if (!order || correlation['payment']) return correlation;
  return { ...correlation, payment: baseReference(order) };
}

/** Hand one inbound delivery to the log, under the payment's ids. Never throws. */
export function emitInbound(source: PaymentsIntegrationLogSource, meta: ExchangeMeta, delivery: ExchangeCapture): void {
  try {
    resolveLog(source).recordInbound({ ...meta, correlation: withPaymentCorrelation(meta.correlation ?? {}) }, delivery);
  } catch {
    // Best-effort: the delivery's own answer never depends on its record.
  }
}
