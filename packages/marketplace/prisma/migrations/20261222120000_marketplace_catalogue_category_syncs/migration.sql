-- @domains: marketplace
-- @12-apps/marketplace: a store's category names on each marketplace (FUT-7684).
-- Additive and replay-safe, like the engine's earlier migrations: one new
-- table, its CHECKs, its unique key and the sweep's index, and one nullable
-- column with no default on the category rows. No foreign key into a host table.
--
-- One row per (store, marketplace): the last ask to bring the marketplace's
-- categories to the host's names and how it ended, and the names its renames
-- took off a category there. The names to send are the host's, read when the
-- job runs.

CREATE TABLE IF NOT EXISTS "marketplace_catalogue_category_syncs" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'SENDING',
    "failure_code" TEXT,
    "failure_detail" TEXT,
    "freed_names" JSONB NOT NULL DEFAULT '[]',
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimed_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_catalogue_category_syncs_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_syncs" ADD CONSTRAINT "marketplace_catalogue_category_syncs_provider_shape"
        CHECK ("provider" ~ '^[A-Z][A-Z0-9_]*$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_syncs" ADD CONSTRAINT "marketplace_catalogue_category_syncs_state_check"
        CHECK ("state" IN ('SENDING', 'SENT', 'FAILED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_catalogue_category_syncs" ADD CONSTRAINT "marketplace_catalogue_category_syncs_failure_code_check"
        CHECK ("failure_code" IS NULL OR "failure_code" IN ('NOT_CONNECTED', 'CREDENTIALS', 'REFUSED', 'UNANSWERED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_catalogue_category_syncs_client_id_provider_key"
    ON "marketplace_catalogue_category_syncs"("client_id", "provider");

-- The sweep's read: the asks still owed, by age.
CREATE INDEX IF NOT EXISTS "marketplace_catalogue_category_syncs_state_requested_at_idx"
    ON "marketplace_catalogue_category_syncs"("state", "requested_at");

-- When a rename of the category went out with no answer read since. NULL, as
-- on every row of today: the marketplace answered to the row's name.
ALTER TABLE "marketplace_catalogue_categories" ADD COLUMN IF NOT EXISTS "rename_sent_at" TIMESTAMP(3);
