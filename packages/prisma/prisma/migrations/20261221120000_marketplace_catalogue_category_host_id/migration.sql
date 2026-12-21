-- @domains: marketplace
-- @12-apps/marketplace: the marketplace's id for a host category is keyed by
-- the host category's id, not its name (FUT-7680). Keyed by name, a category
-- deleted and re-created under the same name inherited the dead one's id, and
-- the marketplace refused every item sent to it. The host adds the foreign key
-- to its own category table, ON DELETE CASCADE, in its own migration: the
-- package knows no host table. A row with no host category (the host's
-- "uncategorised") stays keyed by name, through a partial unique index.
-- Replay-safe. Existing rows keep a NULL host id and stay name-keyed; a host
-- stating category ids resolves fresh rows and may drop the old ones.
ALTER TABLE "marketplace_catalogue_categories" ADD COLUMN IF NOT EXISTS "host_category_id" TEXT;

DROP INDEX IF EXISTS "marketplace_catalogue_categories_client_id_provider_name_key";

CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_catalogue_categories_host_category_key"
    ON "marketplace_catalogue_categories"("client_id", "provider", "host_category_id");

CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_catalogue_categories_unkeyed_name_key"
    ON "marketplace_catalogue_categories"("client_id", "provider", "name")
    WHERE "host_category_id" IS NULL;
