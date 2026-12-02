-- @domains: marketplace
-- @12-apps/marketplace: iFood homologation conformity (FUT-5984).
-- Additive and replay-safe, like the engine's earlier migrations: two nullable
-- columns and one partial index. Nothing the previous release reads changes.
--
-- `acknowledged_at`: when the marketplace was told an inbox event was received
-- (iFood's `events/acknowledgment`), stamped by the `marketplace.acknowledge`
-- job. Existing rows stay NULL; the job only reads rows inside the
-- marketplace's retention (8 hours for iFood), so history is never sent.
--
-- `cancellation_reasons`: the reasons the marketplace lists for cancelling one
-- order (`GET /orders/{id}/cancellationReasons`), read once after its ingest.
-- NULL: the adapter's static list applies.

ALTER TABLE "marketplace_inbox_events" ADD COLUMN IF NOT EXISTS "acknowledged_at" TIMESTAMP(3);
ALTER TABLE "marketplace_acceptances" ADD COLUMN IF NOT EXISTS "cancellation_reasons" JSONB;

CREATE INDEX IF NOT EXISTS "marketplace_inbox_events_unacknowledged_idx"
  ON "marketplace_inbox_events" ("client_id", "received_at")
  WHERE "acknowledged_at" IS NULL;

-- The reconcile pass's read: by marketplace and retention window, every store.
CREATE INDEX IF NOT EXISTS "marketplace_inbox_events_unacknowledged_provider_idx"
  ON "marketplace_inbox_events" ("provider", "received_at")
  WHERE "acknowledged_at" IS NULL;
