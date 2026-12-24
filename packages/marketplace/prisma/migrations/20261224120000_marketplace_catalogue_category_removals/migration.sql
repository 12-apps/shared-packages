-- @domains: marketplace
-- @12-apps/marketplace: a store's categories leaving a marketplace (FUT-7685).
-- Additive and replay-safe, like the engine's earlier migrations: one new
-- table, its CHECKs, its unique key and the sweep's index.
--
-- One row per (store, marketplace, host category, marketplace category): the
-- last ask to remove it or bring it back, how that ended, and what is known of
-- the hide. No foreign key, on purpose: a purge of the host's category must
-- not take the record of what to remove with it.

CREATE TABLE IF NOT EXISTS "marketplace_catalogue_category_removals" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "host_category_id" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "action" TEXT NOT NULL DEFAULT 'REMOVE',
    "state" TEXT NOT NULL DEFAULT 'SENDING',
    "kept_code" TEXT,
    "failure_code" TEXT,
    "failure_detail" TEXT,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMP(3),
    "hide_sent_at" TIMESTAMP(3),
    "hidden_at" TIMESTAMP(3),
    "removed_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_catalogue_category_removals_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_removals" ADD CONSTRAINT "marketplace_catalogue_category_removals_provider_shape"
        CHECK ("provider" ~ '^[A-Z][A-Z0-9_]*$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_removals" ADD CONSTRAINT "marketplace_catalogue_category_removals_action_check"
        CHECK ("action" IN ('REMOVE', 'RESTORE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_removals" ADD CONSTRAINT "marketplace_catalogue_category_removals_state_check"
        CHECK ("state" IN ('SENDING', 'DONE', 'FAILED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_removals" ADD CONSTRAINT "marketplace_catalogue_category_removals_kept_code_check"
        CHECK ("kept_code" IS NULL OR "kept_code" IN ('SHARED', 'ITEMS_ON_SALE', 'ITEMS_LEFT'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_removals" ADD CONSTRAINT "marketplace_catalogue_category_removals_failure_code_check"
        CHECK ("failure_code" IS NULL OR "failure_code" IN ('NOT_CONNECTED', 'CREDENTIALS', 'REFUSED', 'UNANSWERED', 'ITEMS_NOT_MOVED', 'ITEMS_UNREADABLE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_catalogue_category_removals_category_key"
    ON "marketplace_catalogue_category_removals"("client_id", "provider", "host_category_id", "external_id");

-- The sweep's read: the asks still owed, by age.
CREATE INDEX IF NOT EXISTS "marketplace_catalogue_category_removals_state_requested_at_idx"
    ON "marketplace_catalogue_category_removals"("state", "requested_at");
