-- @domains: marketplace
-- @12-apps/marketplace: a store's week on each marketplace (FUT-7394).
-- Additive and replay-safe, like the engine's earlier migrations: one new
-- table, its CHECKs and its unique key. No foreign key into a host table.
--
-- One row per (store, marketplace): the last send of the store's opening
-- hours and how it ended. The week itself is the host's, read at send time.

CREATE TABLE IF NOT EXISTS "marketplace_opening_hours" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'SENDING',
    "failure_code" TEXT,
    "failure_detail" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_opening_hours_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
    ALTER TABLE "marketplace_opening_hours" ADD CONSTRAINT "marketplace_opening_hours_provider_shape"
        CHECK ("provider" ~ '^[A-Z][A-Z0-9_]*$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_opening_hours" ADD CONSTRAINT "marketplace_opening_hours_state_check"
        CHECK ("state" IN ('SENDING', 'SENT', 'FAILED', 'EMPTY'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_opening_hours" ADD CONSTRAINT "marketplace_opening_hours_failure_code_check"
        CHECK ("failure_code" IS NULL OR "failure_code" IN ('NOT_CONNECTED', 'REFUSED', 'UNANSWERED', 'WEEK_ALL_CLOSED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_opening_hours_client_id_provider_key"
    ON "marketplace_opening_hours"("client_id", "provider");
