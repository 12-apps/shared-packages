import { createExchangeCollector, inMerchantExchange, type SettlingCollector } from './exchange-adapters';
import { tenantOf, withExchangeContext, type AttemptRequest, type PaymentsIntegrationLog } from './exchange-log';
import type { ProviderRegistry } from './registry';
import type { MerchantRef, NormalizedWebhookEvent, WebhookDelivery } from './types';
import type { WebhookPipelineObserver } from './webhook-pipeline';

/**
 * Every INBOUND delivery, recorded (FUT-572): accepted, refused before the
 * inbox (credential lookup, signature, freshness) or failed after it. The raw
 * body and headers go to the library, whose redaction runs before any sink
 * sees them — the observer contract (names and reasons only) is unchanged for
 * the host's own observer.
 *
 * The record's "response" is what the pipeline answered: how many events it
 * applied, and which credential field signed the delivery when the adapter
 * can tell (`webhook.signer`).
 *
 * Ids. The log's correlation is one value per kind, so a delivery naming
 * several payments is recorded once per distinct id set (the raw body in
 * each). The calls the delivery makes back to the provider (`webhook.verify`,
 * `webhook.parse`, PagBank's legacy lookup) are recorded ONCE each, with the
 * first event's ids, or on a refusal with the order the adapter reads from the
 * raw body (`referenceOfDelivery`), so the payment's timeline holds them.
 *
 * A REFUSED delivery is anyone's POST: it is recorded as metadata only (the
 * method, the content type, the body's size and the reason), never its body.
 */

interface DeliveryVerdict {
  refusal?: string;
  signer?: string | null;
}

function teeObserver(base: WebhookPipelineObserver | undefined, verdict: DeliveryVerdict): WebhookPipelineObserver {
  return {
    refused(provider, reason) {
      verdict.refusal = reason;
      base?.refused?.(provider, reason);
    },
    accepted(provider, events, ...signer: [string | null | undefined] | []) {
      if (signer.length > 0) verdict.signer = signer[0] ?? null;
      if (signer.length > 0) base?.accepted?.(provider, events, signer[0]);
      else base?.accepted?.(provider, events);
    },
  };
}

/** The ids one event names (its charge's, else its refund's). */
function idsOfEvent(event: NormalizedWebhookEvent): Record<string, string> {
  const subject = event.charge ?? event.refund;
  const out: Record<string, string> = {};
  if (subject?.providerChargeId) out['charge'] = subject.providerChargeId;
  if (subject?.reference) out['order'] = subject.reference;
  return out;
}

/** Each distinct id set the events name, in order; one empty set when none names any. */
export function idSetsOf(events: readonly NormalizedWebhookEvent[]): Record<string, string>[] {
  const seen = new Map<string, Record<string, string>>();
  for (const event of events) {
    const ids = idsOfEvent(event);
    if (Object.keys(ids).length > 0) seen.set(JSON.stringify(ids), ids);
  }
  return seen.size > 0 ? [...seen.values()] : [{}];
}

/** The order a refused delivery names, as its adapter reads it; never throws. */
function refusedIds(
  providers: ProviderRegistry | undefined,
  delivery: WebhookDelivery,
): Record<string, string> {
  try {
    if (!providers?.has(delivery.provider)) return {};
    const reference = providers.get(delivery.provider).referenceOfDelivery?.(delivery.rawBody);
    return reference ? { order: reference } : {};
  } catch {
    return {};
  }
}

/** What a delivery's record says it asked: the whole delivery, or a refused one's metadata. */
function requestOf(delivery: WebhookDelivery, refused: boolean): AttemptRequest {
  if (!refused) return { method: 'POST', headers: delivery.headers, body: delivery.rawBody };
  const contentType = delivery.headers['content-type'];
  return {
    method: 'POST',
    headers: contentType ? { 'content-type': contentType } : ({} as Record<string, string>),
    body: { notRecorded: 'refused delivery', bytes: new TextEncoder().encode(delivery.rawBody).length },
  };
}

interface DeliveryOutcome {
  readonly events?: readonly NormalizedWebhookEvent[];
  readonly verdict: DeliveryVerdict;
  readonly error?: unknown;
}

function responseOf(outcome: DeliveryOutcome) {
  if (!outcome.events) return {};
  const signer = outcome.verdict.signer ? { signer: outcome.verdict.signer } : {};
  return { response: { status: 200, body: { accepted: outcome.events.length, ...signer } } };
}

function record(
  log: PaymentsIntegrationLog,
  merchant: MerchantRef,
  delivery: WebhookDelivery,
  startedAt: Date,
  outcome: DeliveryOutcome,
  idSets: readonly Record<string, string>[],
): void {
  const refused = outcome.verdict.refusal !== undefined;
  for (const correlation of idSets) {
    try {
      log.recordInbound(
        { integration: delivery.provider, operation: 'webhook.delivery', correlation, tenantId: tenantOf(merchant) },
        {
          startedAt,
          request: requestOf(delivery, refused),
          ...responseOf(outcome),
          ...(outcome.error !== undefined ? { error: outcome.error, outcome: refused ? 'refused' : 'failure' } : {}),
        },
      );
    } catch {
      // Best-effort: the delivery's own answer never depends on its record.
    }
  }
}

/** Where a delivery is recorded, and how its adapter names a refused one's order. */
export interface WebhookRecording {
  readonly integrationLog?: PaymentsIntegrationLog;
  readonly webhookObserver?: WebhookPipelineObserver;
  readonly providers?: ProviderRegistry;
}

function settleRefused(collector: SettlingCollector, ids: Record<string, string>): Record<string, string>[] {
  collector.settle(ids);
  return [ids];
}

/**
 * Run the live pipeline for one delivery and record it. No log: the pipeline
 * exactly as before, with the host's observer as given.
 */
export async function recordWebhookDelivery(
  recording: WebhookRecording,
  merchant: MerchantRef,
  delivery: WebhookDelivery,
  run: (observer: WebhookPipelineObserver | undefined) => Promise<NormalizedWebhookEvent[]>,
): Promise<NormalizedWebhookEvent[]> {
  const log = recording.integrationLog;
  if (!log) return run(recording.webhookObserver);
  const verdict: DeliveryVerdict = {};
  const startedAt = new Date();
  const collector = createExchangeCollector();
  try {
    const events = await inMerchantExchange(merchant, () =>
      withExchangeContext({ collector }, () => run(teeObserver(recording.webhookObserver, verdict))),
    );
    const idSets = idSetsOf(events);
    collector.settle(idSets[0] ?? {});
    record(log, merchant, delivery, startedAt, { events, verdict }, idSets);
    return events;
  } catch (error) {
    const idSets = settleRefused(collector, refusedIds(recording.providers, delivery));
    record(log, merchant, delivery, startedAt, { verdict, error }, idSets);
    throw error;
  }
}
