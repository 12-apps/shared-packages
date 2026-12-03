import { inMerchantExchange } from './exchange-adapters';
import { tenantOf, type PaymentsIntegrationLog } from './exchange-log';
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

/** The ids the applied events name: the first charge's (or refund's) ids. */
function correlationOf(events: readonly NormalizedWebhookEvent[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const event of events) {
    const subject = event.charge ?? event.refund;
    if (!subject) continue;
    if (subject.providerChargeId) out['charge'] = subject.providerChargeId;
    if (subject.reference) out['order'] = subject.reference;
    break;
  }
  return out;
}

function record(
  log: PaymentsIntegrationLog,
  merchant: MerchantRef,
  delivery: WebhookDelivery,
  startedAt: Date,
  outcome: { events?: readonly NormalizedWebhookEvent[]; verdict: DeliveryVerdict; error?: unknown },
): void {
  try {
    const refused = outcome.verdict.refusal !== undefined;
    log.recordInbound(
      {
        integration: delivery.provider,
        operation: 'webhook.delivery',
        correlation: correlationOf(outcome.events ?? []),
        tenantId: tenantOf(merchant),
      },
      {
        startedAt,
        request: { method: 'POST', headers: delivery.headers, body: delivery.rawBody },
        ...(outcome.events
          ? {
              response: {
                status: 200,
                body: { accepted: outcome.events.length, ...(outcome.verdict.signer ? { signer: outcome.verdict.signer } : {}) },
              },
            }
          : {}),
        ...(outcome.error !== undefined ? { error: outcome.error, outcome: refused ? 'refused' : 'failure' } : {}),
      },
    );
  } catch {
    // Best-effort: the delivery's own answer never depends on its record.
  }
}

/**
 * Run the live pipeline for one delivery and record it. `log` absent: the
 * pipeline exactly as before, with the host's observer as given.
 */
export async function recordWebhookDelivery(
  log: PaymentsIntegrationLog | undefined,
  merchant: MerchantRef,
  delivery: WebhookDelivery,
  observer: WebhookPipelineObserver | undefined,
  run: (observer: WebhookPipelineObserver | undefined) => Promise<NormalizedWebhookEvent[]>,
): Promise<NormalizedWebhookEvent[]> {
  if (!log) return run(observer);
  const verdict: DeliveryVerdict = {};
  const startedAt = new Date();
  try {
    const events = await inMerchantExchange(merchant, () => run(teeObserver(observer, verdict)));
    record(log, merchant, delivery, startedAt, { events, verdict });
    return events;
  } catch (error) {
    record(log, merchant, delivery, startedAt, { verdict, error });
    throw error;
  }
}
